import type { Db } from "@/db/evolu";
import { loadAllRows } from "@/db/queries";
import type { JobLog } from "@/db/rows";
import type { IdeaId } from "@/db/schema";
import { SUPERSEDED_NOTE } from "@/features/jobs/job-note";
import { cancelJobs, enqueueJob, whenIdle, type JobRequest } from "@/features/jobs/job-runner";
import { isJobUnfinished } from "@/features/jobs/job-view";
import { needsImageNotes } from "@/features/routing/context";
import { isAutomatic, parseRoute } from "@/features/routing/route";
import type { AutomationSignal, ProgressEvent } from "./events";
import type { AutomationBlocker } from "./paid-automation";
import { createPipelineRunner } from "./pipeline-runner";
import { planAutomaticJob } from "./plan-job";
import { createScheduler } from "./scheduler";
import { debounceOf, hasEvent, isOutdatedBy, kindsOf } from "./triggers";

const isSameWork = (job: JobLog, { kind, ideaId, targetId }: JobRequest): boolean =>
  job.jobKind === kind && job.ideaId === ideaId && job.targetId === targetId;

/** Only free local work stops for newer inputs. A paid request is already paid, so it goes on. */
const supersede = async (db: Db, request: JobRequest): Promise<void> => {
  const outdated = (await loadAllRows(db, "jobLog")).filter(
    (job) => isSameWork(job, request) && parseRoute(job)?.tier === "local",
  );
  cancelJobs(db, outdated, SUPERSEDED_NOTE);
};

const keyOf = ({ kind, ideaId, targetId }: JobRequest): string =>
  [kind, ideaId, targetId ?? ""].join(":");

/** These change nothing that a running job reads. */
const KEEPS_INPUTS: ReadonlySet<AutomationSignal["event"]> = new Set<ProgressEvent>([
  "job-finished",
  "idea-opened",
  "question-postponed",
]);

/** The user can remove the last image, or bring back images that already have their notes. */
const hasWork = async (db: Db, { kind, ideaId }: JobRequest): Promise<boolean> =>
  kind !== "image-description" || ideaId === null || needsImageNotes(db, ideaId);

const logError = (error: unknown): void => console.error("Automation failed", error);

/** Starts jobs on events and moves ideas along. Returns a function that ends it. */
export const startAutomation = (db: Db, onBlocked: (blocker: AutomationBlocker) => void) => {
  const scheduler = createScheduler(logError);

  const runWhenIdle = async (request: JobRequest): Promise<void> => {
    await whenIdle(request);
    // A newer event came while the outdated job was stopping. Its own run follows.
    if (scheduler.isScheduled(keyOf(request))) return;
    if (!(await hasWork(db, request))) return;
    const { route } = await planAutomaticJob(db, request.kind);
    if (route) await enqueueJob(db, { ...request, route });
  };

  const schedule = (request: JobRequest, delayMs: number): void =>
    scheduler.schedule(keyOf(request), delayMs, () => runWhenIdle(request));

  const advance = createPipelineRunner(db, { schedule, onBlocked });

  const renew = async (request: JobRequest): Promise<void> => {
    if (!(await planAutomaticJob(db, request.kind)).route) return;
    await supersede(db, request);
    schedule(request, debounceOf(request.kind));
  };

  const localAutomaticJobsOf = async (ideaId: IdeaId): Promise<JobRequest[]> =>
    (await loadAllRows(db, "jobLog")).flatMap((job): JobRequest[] => {
      const { jobKind: kind, targetId } = job;
      if (kind === "replay" || !hasEvent(kind)) return [];
      const isLocal = parseRoute(job)?.tier === "local";
      const isOutdated =
        job.ideaId === ideaId && isJobUnfinished(job) && isAutomatic(job) && isLocal;
      return isOutdated ? [{ kind, ideaId, targetId }] : [];
    });

  const renewJobs = async ({ event, ideaId, targetId = null }: AutomationSignal): Promise<void> => {
    const started = kindsOf(event).map((kind): JobRequest => ({ kind, ideaId, targetId }));
    const isStarted = (request: JobRequest) => started.some((s) => keyOf(s) === keyOf(request));
    const outdated = (await localAutomaticJobsOf(ideaId)).filter(
      (request) => isOutdatedBy(request.kind, event) && !isStarted(request),
    );
    await Promise.all([...started, ...outdated].map(renew));
  };

  const handle = async (signal: AutomationSignal): Promise<void> => {
    const { event, ideaId } = signal;
    if (!KEEPS_INPUTS.has(event)) await renewJobs(signal);
    await advance(ideaId, event !== "idea-opened");
  };

  return {
    handle: (signal: AutomationSignal): void => {
      handle(signal).catch(logError);
    },
    stop: scheduler.clear,
  };
};
