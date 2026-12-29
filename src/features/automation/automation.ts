import type { Db } from "@/db/evolu";
import { loadAllRows } from "@/db/queries";
import type { JobLog } from "@/db/rows";
import type { IdeaId } from "@/db/schema";
import { estimateCost } from "@/features/costs/estimate";
import { loadPricing } from "@/features/costs/pricing";
import { readBattery } from "@/features/jobs/job-conditions";
import { SUPERSEDED_NOTE } from "@/features/jobs/job-note";
import { cancelJobs, enqueueJob, whenIdle, type JobRequest } from "@/features/jobs/job-runner";
import { isJobUnfinished } from "@/features/jobs/job-view";
import { isPhone } from "@/features/local/device-info";
import { installedBytes } from "@/features/local/installs";
import { readHealth } from "@/features/local/model-health";
import { loadActiveModelId } from "@/features/local/use-local-model";
import { localModelFor, routeJob } from "@/features/routing/policy";
import { isAutomatic, parseRoute, type Route } from "@/features/routing/route";
import { readSettings, resolveAiSetup } from "@/features/settings/setting-store";
import type { JobKind } from "@/shared/statuses";
import type { AutomationSignal } from "./events";
import { paidAutomationBlocker } from "./paid-automation";
import { createScheduler } from "./scheduler";
import { debounceOf, kindsOf, triggerOf } from "./triggers";

/** A phone that does not tell its charge cannot keep the promise about the battery. */
const canTellPower = async (): Promise<boolean> => !isPhone() || (await readBattery()) !== null;

/** Returns the route of an automatic job, or null when it may not start by itself now. */
const planAutomaticJob = async (db: Db, kind: JobKind): Promise<Route | null> => {
  const [settingRows, credentials, jobs] = await Promise.all([
    loadAllRows(db, "setting"),
    loadAllRows(db, "credential"),
    loadAllRows(db, "jobLog"),
  ]);
  const settings = readSettings(settingRows);
  if (triggerOf(kind, settings.triggers) !== "auto" || !(await canTellPower())) return null;
  const setup = resolveAiSetup(settings, credentials);
  const local = localModelFor(kind, await loadActiveModelId());
  const now = Date.now();
  const pricing = await loadPricing(db);
  const { eurPerUsd } = pricing;
  const planned = routeJob(kind, settings, setup, local);
  const route = { ...planned, ...estimateCost({ kind, route: planned, jobs, pricing, now }) };
  if (route.tier === "local") {
    if (!local || readHealth().failures[local] || !(await installedBytes(local))) return null;
  } else if (!setup || paidAutomationBlocker({ settings, route, jobs, eurPerUsd, now }))
    return null;
  return { ...route, automatic: true };
};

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

/** Starts jobs on events, by the triggers of the settings. Returns a function that ends it. */
export const startAutomation = (db: Db) => {
  const scheduler = createScheduler((error) => console.error("Automation failed", error));

  const runWhenIdle = async (request: JobRequest): Promise<void> => {
    await whenIdle(request);
    // A newer event came while the outdated job was stopping. Its own run follows.
    if (scheduler.isScheduled(keyOf(request))) return;
    const route = await planAutomaticJob(db, request.kind);
    if (route) await enqueueJob(db, { ...request, route });
  };

  const renew = async (request: JobRequest): Promise<void> => {
    if (!(await planAutomaticJob(db, request.kind))) return;
    await supersede(db, request);
    scheduler.schedule(keyOf(request), debounceOf(request.kind), () => runWhenIdle(request));
  };

  const localAutomaticJobsOf = async (ideaId: IdeaId): Promise<JobRequest[]> =>
    (await loadAllRows(db, "jobLog")).flatMap((job): JobRequest[] => {
      const { jobKind: kind, targetId } = job;
      const isLocal = parseRoute(job)?.tier === "local";
      const isRunning =
        job.ideaId === ideaId && isJobUnfinished(job) && isAutomatic(job) && isLocal;
      return isRunning && kind !== "replay" ? [{ kind, ideaId, targetId }] : [];
    });

  const handle = async ({ event, ideaId, targetId = null }: AutomationSignal): Promise<void> => {
    const started =
      event === "inputs-changed"
        ? []
        : kindsOf(event).map((kind): JobRequest => ({ kind, ideaId, targetId }));
    const isStarted = (request: JobRequest) => started.some((s) => keyOf(s) === keyOf(request));
    const outdated = (await localAutomaticJobsOf(ideaId)).filter((request) => !isStarted(request));
    await Promise.all([...started, ...outdated].map(renew));
  };

  return {
    handle: (signal: AutomationSignal): void => {
      handle(signal).catch((error: unknown) => console.error("Automation failed", error));
    },
    stop: scheduler.clear,
  };
};
