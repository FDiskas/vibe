import type { JobLog, Question } from "@/db/rows";
import { consistencyStateOf } from "@/features/consistency/consistency-freshness";
import { latestJob } from "@/features/jobs/job-view";
import { hasChoices } from "@/features/questions/question-options";
import {
  lastDecisionTime,
  needsAnalysis,
  needsDescription,
  type IdeaFacts,
  type IdeaRows,
} from "@/features/wizard/idea-facts";
import type { JobKind } from "@/shared/statuses";
import type { AutomationLevel } from "./level";

export interface PipelineJob {
  readonly kind: JobKind;
  readonly targetId: string | null;
  /** True when the user waits for the result, so the usual quiet time does not count. */
  readonly isUrgent: boolean;
}

/** One question on the screen and one more in reserve, so the user never waits for the next one. */
const QUESTIONS_AHEAD = 2;
/** Two decisions are the least that can contradict each other. */
const MIN_COMPARED = 2;

/** An earlier try of the same work. A failed one must not start again and again by itself. */
const wasTried = (
  jobs: ReadonlyArray<JobLog>,
  { kind, targetId }: Pick<PipelineJob, "kind" | "targetId">,
  since: string,
): boolean => {
  const latest = latestJob(jobs, kind, targetId);
  return latest !== null && latest.queuedAt >= since;
};

const wantsQuestion = ({ idea }: IdeaRows, { waiting, search, version }: IdeaFacts): boolean =>
  idea.status !== "ready" &&
  idea.settledKey !== version &&
  waiting.length < QUESTIONS_AHEAD &&
  (search === "untried" || search === "continues");

const withoutChoices = ({ jobs }: IdeaRows, { waiting, postponed }: IdeaFacts): Question[] =>
  [...waiting, ...postponed].filter(
    (question) => !hasChoices(question) && latestJob(jobs, "suggestion", question.id) === null,
  );

/** A technology can contradict a product decision too, so the check looks at every answer. */
const lastAnswerTime = (questions: ReadonlyArray<Question>): string =>
  questions
    .filter(({ status }) => status === "resolved")
    .map(({ resolvedAt }) => resolvedAt ?? "")
    .toSorted()
    .at(-1) ?? "";

const wantsCheck = ({ questions, jobs }: IdeaRows, facts: IdeaFacts): boolean =>
  facts.answered.length >= MIN_COMPARED &&
  // The next answer to a contradiction changes the decisions again.
  facts.conflicts.length === 0 &&
  !facts.activeKinds.has("consistency") &&
  consistencyStateOf(questions, jobs) !== "fresh" &&
  !wasTried(jobs, { kind: "consistency", targetId: null }, lastAnswerTime(questions));

const wantsDescription = (
  { idea, questions, jobs, proposals }: IdeaRows,
  facts: IdeaFacts,
): boolean =>
  idea.status === "ready" &&
  facts.waiting.length + facts.postponed.length + facts.conflicts.length === 0 &&
  needsDescription(facts) &&
  !proposals.some(
    ({ kind, decisionsKey }) => kind === "precise" && decisionsKey === facts.version,
  ) &&
  !wasTried(jobs, { kind: "precise-description", targetId: null }, lastDecisionTime(questions));

const wantsAnalysis = ({ idea, jobs }: IdeaRows, facts: IdeaFacts): boolean =>
  idea.status === "ready" &&
  facts.description === "confirmed" &&
  needsAnalysis(facts) &&
  latestJob(jobs, "analysis", null) === null;

const wanted = (kind: JobKind, isUrgent: boolean, targetId: string | null = null): PipelineJob => ({
  kind,
  targetId,
  isUrgent,
});

/** The work that the idea needs now, in order. The state alone decides it, not the last event. */
export const pipelineJobs = (
  rows: IdeaRows,
  facts: IdeaFacts,
  level: AutomationLevel,
): PipelineJob[] => {
  const { idea } = rows;
  if (level === "off" || idea.isArchived || idea.status === "done") return [];
  const isEnd = idea.status === "ready";
  return [
    ...withoutChoices(rows, facts).map(({ id }) => wanted("suggestion", true, id)),
    ...(wantsQuestion(rows, facts) ? [wanted("question-generation", true)] : []),
    ...(wantsCheck(rows, facts) ? [wanted("consistency", isEnd)] : []),
    ...(wantsDescription(rows, facts) ? [wanted("precise-description", true)] : []),
    ...(level === "full" && wantsAnalysis(rows, facts) ? [wanted("analysis", true)] : []),
  ];
};

/**
 * True when every question has an answer and nobody looks for another one. The key keeps the
 * decisions of the last move, so a move that the user took back is not repeated.
 */
export const isSettled = ({ idea }: Pick<IdeaRows, "idea">, facts: IdeaFacts): boolean =>
  !idea.isArchived &&
  (idea.status === "idea" || idea.status === "questions") &&
  idea.settledKey !== facts.version &&
  facts.answered.length > 0 &&
  facts.waiting.length + facts.postponed.length === 0 &&
  (facts.search === "closed" || facts.search === "continues" || facts.search === "untried");
