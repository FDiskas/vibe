import type { JobLog, Question } from "@/db/rows";
import { comparePositions } from "@/db/values";
import { DISMISSED_NOTE, foundIn, SUPERSEDED_NOTE } from "@/features/jobs/job-note";
import { isJobActive, toJobView } from "@/features/jobs/job-view";
import { questionRole } from "@/features/questions/meta-question";

export type PathQuestion = Pick<
  Question,
  | "id"
  | "title"
  | "status"
  | "position"
  | "decisionMarkdown"
  | "decisionRole"
  | "technologyArea"
  | "postponedAt"
  | "resolvedAt"
  | "createdAt"
>;

/**
 * The questions that the wizard asks, in their order. A question about the state of the work is
 * none of them, and an accepted technology belongs to the analysis.
 */
export const pathQuestions = <Q extends PathQuestion>(questions: ReadonlyArray<Q>): Q[] =>
  questions
    .filter((question) => {
      const role = questionRole(question);
      if (question.status === "open") return role !== "meta";
      return question.status === "resolved" && role === "product" && !question.technologyArea;
    })
    .toSorted(comparePositions);

export const waitingQuestions = <Q extends PathQuestion>(questions: ReadonlyArray<Q>): Q[] =>
  pathQuestions(questions).filter(({ status, postponedAt }) => status === "open" && !postponedAt);

/** The question that was skipped first comes back first. */
export const postponedQuestions = <Q extends PathQuestion>(questions: ReadonlyArray<Q>): Q[] =>
  pathQuestions(questions)
    .filter(({ status, postponedAt }) => status === "open" && postponedAt)
    .toSorted((a, b) => (a.postponedAt ?? "").localeCompare(b.postponedAt ?? ""));

export const answeredQuestions = <Q extends PathQuestion>(questions: ReadonlyArray<Q>): Q[] =>
  pathQuestions(questions).filter(({ status }) => status === "resolved");

/** "closed" means that Amber has nothing more to ask, or that the user goes on without it. */
export type QuestionSearch = "untried" | "active" | "problem" | "closed" | "continues";

/** A model that always finds one more question must not keep the idea in this stage for ever. */
const MAX_AUTOMATIC_QUESTIONS = 15;

const isQuestionJob = ({ jobKind }: Pick<JobLog, "jobKind">): boolean =>
  jobKind === "question-generation" || jobKind === "question-batch";

export const latestQuestionJob = (jobs: ReadonlyArray<JobLog>): JobLog | null =>
  jobs
    .filter(isQuestionJob)
    .toSorted((a, b) => a.queuedAt.localeCompare(b.queuedAt))
    .at(-1) ?? null;

export const questionSearchOf = (
  {
    questions,
    jobs,
  }: Readonly<{ questions: ReadonlyArray<PathQuestion>; jobs: ReadonlyArray<JobLog> }>,
  now: number,
): QuestionSearch => {
  const latest = latestQuestionJob(jobs);
  if (!latest)
    return questions.some(({ status }) => status !== "suggested") ? "continues" : "untried";
  const view = toJobView(latest, now);
  if (isJobActive(view)) return "active";
  if (latest.note === DISMISSED_NOTE) return "closed";
  if (latest.note === SUPERSEDED_NOTE) return "continues";
  if (view.state !== "done") return "problem";
  const isNothingNew = questions.every(({ createdAt }) => createdAt <= latest.queuedAt);
  const isEmpty = foundIn(latest.note) === 0 && isNothingNew;
  return isEmpty || pathQuestions(questions).length >= MAX_AUTOMATIC_QUESTIONS
    ? "closed"
    : "continues";
};
