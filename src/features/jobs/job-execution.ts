import type { Db } from "@/db/evolu";
import { loadAllRows } from "@/db/queries";
import type { JobLog } from "@/db/rows";
import type { JobLogId } from "@/db/schema";
import { nowIso, toNumber } from "@/db/values";
import { forgetInBackground } from "@/features/ai/background/ask-in-background";
import { capabilitiesFor } from "@/features/ai/execute-call";
import { announce } from "@/features/automation/events";
import { BLOCKER_TEXTS, paidAutomationBlocker } from "@/features/automation/paid-automation";
import { loadPricing } from "@/features/costs/pricing";
import { loadIdea } from "@/features/board/idea-store";
import { isPaidJob, parseRoute, type Route } from "@/features/routing/route";
import { loadAiSetup, readSettings, type AiSetup } from "@/features/settings/setting-store";
import { JOB_STUCK_AFTER_MS } from "@/shared/limits";
import { createJobAsk, type JobUsage } from "./job-ai";
import { waitUntilOnline } from "./job-conditions";
import { JobCancelledError, JobStuckError, toJobFailure } from "./job-errors";
import { foundNote } from "./job-note";
import { takeTurn } from "./job-turn";
import type { JobHandlers, JobResult } from "./job-runner";
import { announceLimit, isSpendLimit } from "./quota";

let handlers: JobHandlers | null = null;

export const registerJobHandlers = (jobHandlers: JobHandlers): void => {
  handlers = jobHandlers;
};

/** A finished job without any saved calls would count as an unknown price. */
const NO_CALLS = "[]";

const NO_API: AiSetup = {
  credential: { provider: "custom", secret: "", baseUrl: null },
  capabilities: { vision: true, webSearch: false, structuredOutput: false },
  language: "en",
  model: "",
};

export const loadJob = async (db: Db, id: JobLogId): Promise<JobLog | null> =>
  (await loadAllRows(db, "jobLog")).find((job) => job.id === id) ?? null;

/** A job that continues keeps its start, unless its answer waited longer than a job may take. */
const startTimeOf = ({ startedAt }: JobLog, { tier }: Route): number => {
  // Nothing keeps the answer of a local model over a reload, so its work starts again.
  if (tier === "local") return Date.now();
  const earlier = startedAt === null ? Number.NaN : Date.parse(startedAt);
  return Date.now() - earlier < JOB_STUCK_AFTER_MS ? earlier : Date.now();
};

const toUsageColumns = ({ contextChars, outputChars, responseMs, calls }: JobUsage) => ({
  callsJson: JSON.stringify(calls),
  contextChars: toNumber(contextChars),
  outputChars: toNumber(outputChars),
  responseMs: responseMs === null ? null : toNumber(responseMs),
});

const runHandler = async (
  db: Db,
  { job, route, signal }: { job: JobLog; route: Route; signal: AbortSignal },
): Promise<JobResult | void> => {
  const { id, jobKind: kind, ideaId, targetId } = job;
  if (kind === "replay") return;
  const api = await loadAiSetup(db);
  const setup = api ?? NO_API;
  if (!api && route.tier !== "local") throw new Error("Nustatykite DI tiekėją.");
  const handler = handlers?.[kind];
  if (!handler) throw new Error(`No handler is registered for ${kind}.`);
  if (!ideaId) throw new Error("The AI settings or the idea of this job are gone.");
  return handler({
    kind,
    ideaId,
    targetId,
    db,
    setup: {
      ...setup,
      capabilities: capabilitiesFor(setup, route.tier, route.models[route.tier]),
    },
    ask: createJobAsk({
      jobId: id,
      owner: db.appOwner.id,
      ideaTitle: (await loadIdea(db, ideaId))?.title ?? "",
      secrets: (await loadAllRows(db, "credential")).map((c) => c.secret),
      kind,
      ideaId,
      route,
      pricing: await loadPricing(db),
      setup,
      signal,
      onUsage: (usage) => db.update("jobLog", { id, ...toUsageColumns(usage) }),
      onFollowUp: (followUp) =>
        db.update("jobLog", { id, routeJson: JSON.stringify({ ...route, followUp }) }),
    }),
  });
};

/** The settings can change while a paid automatic job waits, for example without a network. */
const checkPaidAutomation = async (db: Db, id: JobLogId, route: Route): Promise<void> => {
  if (!route.automatic || route.tier === "local") return;
  const settings = readSettings(await loadAllRows(db, "setting"));
  const others = (await loadAllRows(db, "jobLog")).filter((job) => job.id !== id);
  const { eurPerUsd } = await loadPricing(db);
  const now = Date.now();
  const blocker = paidAutomationBlocker({ settings, route, jobs: others, eurPerUsd, now });
  if (blocker) throw new Error(BLOCKER_TEXTS[blocker]);
};

interface ExecuteOptions {
  readonly abort: AbortController;
  readonly cancelJobs: (jobs: ReadonlyArray<JobLog>) => void;
}

export const executeJob = async (
  db: Db,
  job: JobLog,
  { abort, cancelJobs }: ExecuteOptions,
): Promise<void> => {
  const { id } = job;
  let startedAt = Date.now();
  const finish = (values: Omit<Parameters<typeof db.update<"jobLog">>[1], "id">): void => {
    db.update("jobLog", {
      id,
      ...values,
      finishedAt: nowIso(),
      durationMs: toNumber(Date.now() - startedAt),
    });
  };
  const route = parseRoute(job);

  const work = async (signal: AbortSignal): Promise<JobResult | void> => {
    startedAt = startTimeOf(job, route!);
    const stuckTimer = setTimeout(
      () => abort.abort(new JobStuckError()),
      startedAt + JOB_STUCK_AFTER_MS - Date.now(),
    );
    db.update("jobLog", {
      id,
      status: "running",
      startedAt: new Date(startedAt).toISOString(),
      note: null,
    });
    try {
      return await runHandler(db, { job, route: route!, signal });
    } finally {
      clearTimeout(stuckTimer);
    }
  };

  try {
    if (!route) throw new Error("The settings of this job are gone.");
    // Only a job that did not start yet needs the network. The answer of another one can be here.
    if (job.status === "queued" && route.tier !== "local") {
      await waitUntilOnline(abort.signal);
      await checkPaidAutomation(db, id, route);
    }
    const rules = readSettings(await loadAllRows(db, "setting"));
    const result = await takeTurn(
      {
        route,
        rules,
        signal: abort.signal,
        onWait: (note) => db.update("jobLog", { id, status: "queued", startedAt: null, note }),
      },
      work,
    );
    finish({
      status: "done",
      note: result ? foundNote(result.found) : null,
      ...(result?.record && { resultJson: JSON.stringify(result.record) }),
      ...(result?.isWithoutModel && { callsJson: NO_CALLS }),
    });
  } catch (error) {
    // Another tab can stop the request before this tab reads the changed row.
    if (error instanceof JobCancelledError) abort.abort(error);
    const secret = (await loadAiSetup(db))?.credential.secret ?? "";
    const failure = toJobFailure(abort.signal.aborted ? abort.signal.reason : error, secret);
    finish(failure);
    const { errorName, errorMessage } = failure;
    const isLimit = route?.tier !== "local" && isSpendLimit(errorName ?? "", errorMessage ?? "");
    if (errorMessage && isLimit) {
      const others = (await loadAllRows(db, "jobLog")).filter((other) => other.id !== id);
      cancelJobs(others.filter(isPaidJob));
      announceLimit(errorMessage);
    }
  }
  // The read proves that the result is saved. Until then a reload still needs the stored answer.
  await loadJob(db, id);
  if (job.ideaId) announce({ event: "job-finished", ideaId: job.ideaId });
  await forgetInBackground(id);
};
