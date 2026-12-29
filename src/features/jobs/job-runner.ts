import { onlineManager } from "@tanstack/react-query";
import type { Db } from "@/db/evolu";
import { loadAllRows } from "@/db/queries";
import type { IdeaId, JobLogId } from "@/db/schema";
import { nowIso, toNumber } from "@/db/values";
import { runAiTask, type AiTask } from "@/features/ai/run-ai-task";
import { loadAiSetup, type AiSetup } from "@/features/settings/setting-store";
import { describeError, queryClient } from "@/lib/api";
import { getDeviceId } from "@/lib/device";
import { JOB_STUCK_AFTER_MS } from "@/shared/limits";
import { sanitizeSecrets } from "@/shared/sanitize";
import type { JobKind } from "@/shared/statuses";
import type { z } from "zod";
import { INTERRUPTED_NOTE } from "./job-view";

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

export type JobHandler = (context: JobContext) => Promise<void>;
export type JobHandlers = Record<JobKind, JobHandler>;

/** These jobs check the newest data, so a request during a run needs one more run after it. */
const REPEATABLE_KINDS = new Set<JobKind>(["consistency", "precise-description"]);

const LOCK_PREFIX = "vibe-job:";
const activeJobs = new Set<string>();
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

class JobStuckError extends Error {
  override readonly name = "JobStuckError";
  override readonly message = "The job took longer than five minutes and was stopped.";
}

const executeJob = async (
  db: Db,
  request: JobRequest,
  { id, setup }: { id: JobLogId; setup: AiSetup },
): Promise<void> => {
  const handler = handlers?.[request.kind];
  if (!handler) throw new Error(`No handler is registered for ${request.kind}.`);
  const startedAt = Date.now();
  let contextChars = 0;
  db.update("jobLog", {
    id,
    status: "running",
    startedAt: new Date(startedAt).toISOString(),
  });

  const abort = new AbortController();
  const stuckTimer = setTimeout(() => abort.abort(new JobStuckError()), JOB_STUCK_AFTER_MS);
  const finish = (values: Parameters<typeof db.update<"jobLog">>[1]): void => {
    db.update("jobLog", {
      ...values,
      finishedAt: nowIso(),
      durationMs: toNumber(Date.now() - startedAt),
      contextChars: toNumber(contextChars),
    });
  };

  try {
    await handler({
      ...request,
      db,
      setup,
      enqueue: (next) => void enqueueJob(db, next),
      ask: (task) =>
        runAiTask(task, {
          setup,
          signal: abort.signal,
          onContextSent: (chars) => {
            contextChars += chars;
          },
        }),
    });
    finish({ id, status: "done" });
  } catch (error) {
    const cause = abort.signal.aborted ? abort.signal.reason : error;
    const { name, message } = describeError(cause);
    finish({
      id,
      status: cause instanceof JobStuckError ? "stuck" : "failed",
      errorName: name,
      errorMessage: sanitizeSecrets(message, [setup.credential.secret]),
    });
  } finally {
    clearTimeout(stuckTimer);
  }
};

/** Holds a browser lock while the job lives, so other tabs can tell a live job from a dead one. */
const runLocked = (id: JobLogId, task: () => Promise<void>): Promise<void> =>
  navigator.locks.request(`${LOCK_PREFIX}${id}`, task);

/**
 * Starts a background job and records it. Offline, the job waits in the queue
 * and continues when the network returns. Returns false when AI is not set up.
 */
export const enqueueJob = async (db: Db, request: JobRequest): Promise<boolean> => {
  const setup = await loadAiSetup(db);
  if (!setup) return false;
  const key = jobKey(request);
  if (activeJobs.has(key)) {
    if (REPEATABLE_KINDS.has(request.kind)) repeatRequests.set(key, request);
    return true;
  }
  activeJobs.add(key);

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
      note: onlineManager.isOnline() ? null : "offline",
    });
    const mutation = queryClient.getMutationCache().build(queryClient, {
      mutationKey: ["ai-job", key],
      mutationFn: () => executeJob(db, request, { id, setup }),
      networkMode: "online",
      retry: false,
    });
    await runLocked(id, () => mutation.execute(undefined));
  } finally {
    activeJobs.delete(key);
  }

  const repeat = repeatRequests.get(key);
  repeatRequests.delete(key);
  if (repeat) void enqueueJob(db, repeat);
  return true;
};

/** Jobs of this device whose page is gone stay stopped until the user retries them. */
export const markInterruptedJobs = async (db: Db): Promise<void> => {
  const [jobs, locks] = await Promise.all([loadAllRows(db, "jobLog"), navigator.locks.query()]);
  const liveLocks = new Set(
    [...(locks.held ?? []), ...(locks.pending ?? [])].map((lock) => lock.name),
  );
  const deviceId = getDeviceId();
  for (const job of jobs) {
    const isUnfinished = job.status === "queued" || job.status === "running";
    if (!isUnfinished || job.deviceId !== deviceId || liveLocks.has(`${LOCK_PREFIX}${job.id}`))
      continue;
    db.update("jobLog", {
      id: job.id,
      status: "stuck",
      note: INTERRUPTED_NOTE,
      finishedAt: nowIso(),
      errorName: "Interrupted",
      errorMessage: "The page was closed or reloaded while the job was running.",
    });
  }
};
