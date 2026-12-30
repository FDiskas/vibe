import type { Db } from "@/db/evolu";
import { loadAllRows, loadIdeaRows } from "@/db/queries";
import type { IdeaId } from "@/db/schema";
import { loadIdea } from "@/features/board/idea-store";
import type { JobRequest } from "@/features/jobs/job-runner";
import { readSettings } from "@/features/settings/setting-store";
import { factsOf, type IdeaFacts, type IdeaRows } from "@/features/wizard/idea-facts";
import type { JobKind } from "@/shared/statuses";
import { automationPlanOf } from "./level";
import type { AutomationBlocker } from "./paid-automation";
import { isSettled, pipelineJobs, type PipelineJob } from "./pipeline";
import { planAutomaticJob } from "./plan-job";
import { moveToReady } from "./settle";
import { debounceOf } from "./triggers";

const loadRows = async (db: Db, ideaId: IdeaId): Promise<IdeaRows | null> => {
  const idea = await loadIdea(db, ideaId);
  if (!idea) return null;
  const [questions, conflicts, jobs, proposals, reports, technologyItems, items] =
    await Promise.all([
      loadIdeaRows(db, "question", ideaId),
      loadIdeaRows(db, "conflict", ideaId),
      loadIdeaRows(db, "jobLog", ideaId),
      loadIdeaRows(db, "proposal", ideaId),
      loadIdeaRows(db, "analysisReport", ideaId),
      loadIdeaRows(db, "technologyItem", ideaId),
      loadIdeaRows(db, "verificationItem", ideaId),
    ]);
  return { idea, questions, conflicts, jobs, proposals, reports, technologyItems, items };
};

interface RunnerOptions {
  /** Starts the job after the delay. A newer request for the same work replaces this one. */
  readonly schedule: (request: JobRequest, delayMs: number) => void;
  readonly onBlocked: (blocker: AutomationBlocker) => void;
}

const isCheckRunning = ({ activeKinds }: IdeaFacts): boolean => activeKinds.has("consistency");

/** Moves one idea along its path: starts what it needs now, or moves it to the next status. */
export const createPipelineRunner = (db: Db, { schedule, onBlocked }: RunnerOptions) => {
  const queue = new Map<IdeaId, Promise<void>>();

  const start = async (
    ideaId: IdeaId,
    jobs: ReadonlyArray<PipelineJob>,
  ): Promise<ReadonlySet<JobKind>> => {
    const started = new Set<JobKind>();
    for (const { kind, targetId, isUrgent } of jobs) {
      // The check can still change the decisions that the description is made from.
      if (kind === "precise-description" && started.has("consistency")) continue;
      const planned = await planAutomaticJob(db, kind);
      if (planned.route) {
        started.add(kind);
        schedule({ kind, ideaId, targetId }, isUrgent ? 0 : debounceOf(kind));
      } else if (planned.blocker) onBlocked(planned.blocker);
    }
    return started;
  };

  const readLevel = async () =>
    automationPlanOf(readSettings(await loadAllRows(db, "setting"))).level;

  const advance = async (ideaId: IdeaId, startsJobs: boolean): Promise<void> => {
    const rows = await loadRows(db, ideaId);
    if (!rows) return;
    const facts = factsOf(rows, Date.now());
    const wanted = startsJobs
      ? pipelineJobs(rows, facts, await readLevel()).filter(
          ({ kind }) => !(kind === "precise-description" && isCheckRunning(facts)),
        )
      : [];
    const started = await start(ideaId, wanted);
    if (started.has("question-generation") || !isSettled(rows, facts)) return;
    await moveToReady(db, rows.idea);
    if (startsJobs) await advance(ideaId, startsJobs);
  };

  /** Two events of one idea run one after the other, so that they never do the same step twice. */
  return (ideaId: IdeaId, startsJobs: boolean): Promise<void> => {
    const previous = queue.get(ideaId) ?? Promise.resolve();
    const next = previous.catch(() => undefined).then(() => advance(ideaId, startsJobs));
    queue.set(ideaId, next);
    return next;
  };
};
