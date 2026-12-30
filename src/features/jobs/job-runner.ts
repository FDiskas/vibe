import type { Db } from "@/db/evolu";
import { loadAllRows } from "@/db/queries";
import type { JobLog } from "@/db/rows";
import type { IdeaId, JobLogId } from "@/db/schema";
import { nowIso, toNumber } from "@/db/values";
import { forgetInBackground } from "@/features/ai/background/ask-in-background";
import type { AiTask } from "@/features/ai/run-ai-task";
import type { CheckRecord } from "@/features/consistency/check-record";
import type { Route } from "@/features/routing/route";
import { loadAiSetup, type AiSetup } from "@/features/settings/setting-store";
import { queryClient } from "@/lib/api";
import { getDeviceId } from "@/lib/device";
import type { JobKind } from "@/shared/statuses";
import type { z } from "zod";
import { JobCancelledError } from "./job-errors";
import { executeJob, loadJob } from "./job-execution";
import { OFFLINE_NOTE } from "./job-note";
import { isJobUnfinished } from "./job-view";

export interface JobRequest {
  readonly kind: JobKind;
  readonly ideaId: IdeaId;
  /** The question or other item the job works on, or null for the whole idea. */
  readonly targetId: string | null;
}

export interface JobContext extends JobRequest {
  readonly db: Db;
  readonly setup: AiSetup;
  readonly ask: <Schema extends z.ZodObject>(task: AiTask<Schema>) => Promise<z.infer<Schema>>;
}

/** Lets the app say that a job is done, also when it found nothing. */
export interface JobResult {
  readonly found: number;
  /** What a check keeps in the log, so that a later check of the same input repeats it. */
  readonly record?: CheckRecord;
  /** True when a stored result answered, so the job cost nothing. */
  readonly isWithoutModel?: boolean;
}

/**
 * After a reload a job runs again from its start and gets the stored answers for the same
 * requests. A handler must therefore change data only after its AI call, or in a repeatable way.
 */
export type JobHandler = (context: JobContext) => Promise<JobResult | void>;
export type JobHandlers = Record<JobKind, JobHandler>;

const LOCK_PREFIX = "vibe-job:";
/** Jobs that this tab runs, or that it takes over when the tab that runs them closes. */
const ownJobs = new Map<JobLogId, AbortController>();
/** The run of each kind and target, so that the same work never runs twice at once. */
const activeRuns = new Map<string, Promise<void>>();

const jobKey = ({ kind, ideaId, targetId }: JobRequest): string =>
  [kind, ideaId, targetId ?? ""].join(":");

const countAttempts = async (db: Db, request: JobRequest): Promise<number> => {
  const jobs = await loadAllRows(db, "jobLog");
  const same = jobs.filter(
    (job) =>
      job.jobKind === request.kind &&
      job.ideaId === request.ideaId &&
      job.targetId === request.targetId,
  );
  const lastSuccess = same.findLastIndex((job) => job.status === "done");
  return same.length - (lastSuccess + 1);
};

/** Stops jobs. The change of the row also stops them in other tabs and on other devices. */
export const cancelJobs = (
  db: Db,
  jobs: ReadonlyArray<JobLog>,
  note: string | null = null,
): void => {
  for (const job of jobs.filter(isJobUnfinished)) {
    db.update("jobLog", { id: job.id, status: "cancelled", finishedAt: nowIso(), note });
    ownJobs.get(job.id)?.abort(new JobCancelledError());
    // Does not wait for the tab that runs the job, because each second of a request can cost.
    if (job.deviceId === getDeviceId()) void forgetInBackground(job.id);
  }
};

/** The browser lock lets only one tab run a job. Another tab gets it when the first one closes. */
const runJob = async (db: Db, id: JobLogId, request: JobRequest): Promise<void> => {
  const abort = new AbortController();
  ownJobs.set(id, abort);
  try {
    await navigator.locks.request(`${LOCK_PREFIX}${id}`, async () => {
      const job = await loadJob(db, id);
      if (!job || !isJobUnfinished(job)) return;
      const mutation = queryClient.getMutationCache().build(queryClient, {
        mutationKey: ["ai-job", jobKey(request)],
        mutationFn: () =>
          executeJob(db, job, { abort, cancelJobs: (jobs) => cancelJobs(db, jobs) }),
        networkMode: "always",
        retry: false,
      });
      await mutation.execute(undefined);
    });
  } finally {
    ownJobs.delete(id);
  }
};

const track = async (request: JobRequest, run: () => Promise<void>): Promise<void> => {
  const key = jobKey(request);
  const active = run();
  activeRuns.set(key, active);
  try {
    await active;
  } finally {
    if (activeRuns.get(key) === active) activeRuns.delete(key);
  }
};

/** Resolves when no job of this kind and target runs in this tab. */
export const whenIdle = async (request: JobRequest): Promise<void> => {
  await activeRuns.get(jobKey(request))?.catch(() => undefined);
};

/**
 * Starts a background job and records it. Offline, the job waits in the queue
 * and continues when the network returns. Returns false when AI is not set up.
 */
export const enqueueJob = async (
  db: Db,
  request: JobRequest & { route: Route },
): Promise<boolean> => {
  if (request.route.tier !== "local" && !(await loadAiSetup(db))) return false;
  if (activeRuns.has(jobKey(request))) return true;
  await track(request, async () => {
    const attempt = (await countAttempts(db, request)) + 1;
    const { id } = db.insert("jobLog", {
      ideaId: request.ideaId,
      targetId: request.targetId,
      jobKind: request.kind,
      routeJson: JSON.stringify(request.route),
      deviceId: getDeviceId(),
      attempt: toNumber(attempt),
      status: "queued",
      queuedAt: nowIso(),
      note: request.route.tier === "local" || navigator.onLine ? null : OFFLINE_NOTE,
    });
    await runJob(db, id, request);
  });
  return true;
};

/** Continues the jobs that this device started before a reload, and stops the cancelled ones. */
export const superviseJobs = (db: Db, jobs: ReadonlyArray<JobLog>): void => {
  const deviceId = getDeviceId();
  for (const { id, status, jobKind: kind, ideaId, targetId, ...job } of jobs) {
    const abort = ownJobs.get(id);
    if (status === "cancelled") abort?.abort(new JobCancelledError());
    const isMine = job.deviceId === deviceId && isJobUnfinished({ status });
    if (kind !== "replay" && isMine && !abort && ideaId && job.routeJson) {
      const request = { kind, ideaId, targetId };
      void track(request, () => runJob(db, id, request));
    }
  }
};
