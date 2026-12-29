import type { Db } from "@/db/evolu";
import { loadAllRows } from "@/db/queries";
import type { JobLog } from "@/db/rows";
import type { IdeaId, JobLogId } from "@/db/schema";
import { nowIso, toNumber } from "@/db/values";
import { forgetInBackground } from "@/features/ai/background/ask-in-background";
import type { AiTask } from "@/features/ai/run-ai-task";
import { loadAiSetup, type AiSetup } from "@/features/settings/setting-store";
import { queryClient } from "@/lib/api";
import { getDeviceId } from "@/lib/device";
import { JOB_STUCK_AFTER_MS } from "@/shared/limits";
import type { JobKind } from "@/shared/statuses";
import type { z } from "zod";
import { createJobAsk, type JobUsage } from "./job-ai";
import { JobCancelledError, JobStuckError, toJobFailure } from "./job-errors";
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
  readonly enqueue: (request: JobRequest) => void;
}

/**
 * After a reload a job runs again from its start and gets the stored answers for the same
 * requests. A handler must therefore change data only after its AI call, or in a repeatable way.
 */
export type JobHandler = (context: JobContext) => Promise<void>;
export type JobHandlers = Record<JobKind, JobHandler>;

/** These jobs check the newest data, so a request during a run needs one more run after it. */
const REPEATABLE_KINDS = new Set<JobKind>(["consistency", "precise-description"]);

const LOCK_PREFIX = "vibe-job:";
/** Jobs that this tab runs, or that it takes over when the tab that runs them closes. */
const ownJobs = new Map<JobLogId, AbortController>();
const activeKeys = new Set<string>();
const repeatRequests = new Map<string, JobRequest>();

let handlers: JobHandlers | null = null;

export const registerJobHandlers = (jobHandlers: JobHandlers): void => {
  handlers = jobHandlers;
};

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

const loadJob = async (db: Db, id: JobLogId): Promise<JobLog | null> =>
  (await loadAllRows(db, "jobLog")).find((job) => job.id === id) ?? null;

const waitUntilOnline = (signal: AbortSignal): Promise<void> => {
  if (navigator.onLine) return Promise.resolve();
  return new Promise((resolve, reject) => {
    window.addEventListener("online", () => resolve(), { once: true, signal });
    signal.addEventListener("abort", () => reject(signal.reason), { once: true });
  });
};

/** A job that continues keeps its start, unless its answer waited longer than a job may take. */
const startTimeOf = ({ startedAt }: JobLog): number => {
  const earlier = startedAt === null ? Number.NaN : Date.parse(startedAt);
  return Date.now() - earlier < JOB_STUCK_AFTER_MS ? earlier : Date.now();
};

const toUsageColumns = ({ contextChars, outputChars, responseMs }: JobUsage) => ({
  contextChars: toNumber(contextChars),
  outputChars: toNumber(outputChars),
  responseMs: responseMs === null ? null : toNumber(responseMs),
});

const runHandler = async (db: Db, job: JobLog, abort: AbortController): Promise<void> => {
  const { id, jobKind: kind, ideaId, targetId } = job;
  const { signal } = abort;
  const setup = await loadAiSetup(db);
  const handler = handlers?.[kind];
  if (!handler) throw new Error(`No handler is registered for ${kind}.`);
  if (!setup || !ideaId) throw new Error("The AI settings or the idea of this job are gone.");
  await handler({
    kind,
    ideaId,
    targetId,
    db,
    setup,
    enqueue: (next) => void enqueueJob(db, next),
    ask: createJobAsk({
      jobId: id,
      setup,
      signal,
      onUsage: (usage) => db.update("jobLog", { id, ...toUsageColumns(usage) }),
    }),
  });
};

const executeJob = async (db: Db, job: JobLog, abort: AbortController): Promise<void> => {
  const { id } = job;
  const { signal } = abort;
  let startedAt = Date.now();
  let stuckTimer: ReturnType<typeof setTimeout> | undefined;
  const finish = (values: Omit<Parameters<typeof db.update<"jobLog">>[1], "id">): void => {
    db.update("jobLog", {
      id,
      ...values,
      finishedAt: nowIso(),
      durationMs: toNumber(Date.now() - startedAt),
    });
  };

  try {
    // Only a job that did not start yet needs the network. The answer of another one can be here.
    if (job.status === "queued") await waitUntilOnline(signal);
    startedAt = startTimeOf(job);
    stuckTimer = setTimeout(
      () => abort.abort(new JobStuckError()),
      startedAt + JOB_STUCK_AFTER_MS - Date.now(),
    );
    db.update("jobLog", {
      id,
      status: "running",
      startedAt: new Date(startedAt).toISOString(),
    });
    await runHandler(db, job, abort);
    finish({ status: "done" });
  } catch (error) {
    // Another tab can stop the request before this tab reads the changed row.
    if (error instanceof JobCancelledError) abort.abort(error);
    const secret = (await loadAiSetup(db))?.credential.secret ?? "";
    finish(toJobFailure(signal.aborted ? signal.reason : error, secret));
  } finally {
    clearTimeout(stuckTimer);
  }
  // The read proves that the result is saved. Until then a reload still needs the stored answer.
  await loadJob(db, id);
  await forgetInBackground(id);
};

const isCancelled = ({ reason }: AbortSignal): boolean => reason instanceof JobCancelledError;

/** The browser lock lets only one tab run a job. Another tab gets it when the first one closes. */
const runJob = async (db: Db, id: JobLogId, request: JobRequest): Promise<void> => {
  const key = jobKey(request);
  const abort = new AbortController();
  ownJobs.set(id, abort);
  activeKeys.add(key);
  try {
    await navigator.locks.request(`${LOCK_PREFIX}${id}`, async () => {
      const job = await loadJob(db, id);
      if (!job || !isJobUnfinished(job)) return;
      const mutation = queryClient.getMutationCache().build(queryClient, {
        mutationKey: ["ai-job", key],
        mutationFn: () => executeJob(db, job, abort),
        networkMode: "always",
        retry: false,
      });
      await mutation.execute(undefined);
    });
  } finally {
    ownJobs.delete(id);
    activeKeys.delete(key);
  }

  const repeat = repeatRequests.get(key);
  repeatRequests.delete(key);
  if (repeat && !isCancelled(abort.signal)) void enqueueJob(db, repeat);
};

/**
 * Starts a background job and records it. Offline, the job waits in the queue
 * and continues when the network returns. Returns false when AI is not set up.
 */
export const enqueueJob = async (db: Db, request: JobRequest): Promise<boolean> => {
  if (!(await loadAiSetup(db))) return false;
  const key = jobKey(request);
  if (activeKeys.has(key)) {
    if (REPEATABLE_KINDS.has(request.kind)) repeatRequests.set(key, request);
    return true;
  }
  activeKeys.add(key);
  try {
    const attempt = (await countAttempts(db, request)) + 1;
    const { id } = db.insert("jobLog", {
      ideaId: request.ideaId,
      targetId: request.targetId,
      jobKind: request.kind,
      deviceId: getDeviceId(),
      attempt: toNumber(attempt),
      status: "queued",
      queuedAt: nowIso(),
      note: navigator.onLine ? null : "offline",
    });
    await runJob(db, id, request);
  } finally {
    activeKeys.delete(key);
  }
  return true;
};

/** Stops jobs. The change of the row also stops them in other tabs and on other devices. */
export const cancelJobs = (db: Db, jobs: ReadonlyArray<JobLog>): void => {
  for (const job of jobs.filter(isJobUnfinished)) {
    db.update("jobLog", { id: job.id, status: "cancelled", finishedAt: nowIso() });
    ownJobs.get(job.id)?.abort(new JobCancelledError());
    // Does not wait for the tab that runs the job, because each second of a request can cost.
    if (job.deviceId === getDeviceId()) void forgetInBackground(job.id);
  }
};

/** Continues the jobs that this device started before a reload, and stops the cancelled ones. */
export const superviseJobs = (db: Db, jobs: ReadonlyArray<JobLog>): void => {
  const deviceId = getDeviceId();
  for (const { id, status, jobKind: kind, ideaId, targetId, ...job } of jobs) {
    const abort = ownJobs.get(id);
    if (status === "cancelled") abort?.abort(new JobCancelledError());
    const isMine = job.deviceId === deviceId && isJobUnfinished({ status });
    if (isMine && !abort && ideaId) void runJob(db, id, { kind, ideaId, targetId });
  }
};
