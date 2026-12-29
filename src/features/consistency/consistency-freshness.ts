import type { GlossaryTerm, Idea, JobLog, Question } from "@/db/rows";
import { productQuestions } from "@/features/questions/meta-question";

export interface CheckedContent {
  readonly idea: Pick<Idea, "createdAt" | "updatedAt">;
  readonly questions: ReadonlyArray<
    Pick<Question, "createdAt" | "updatedAt" | "title" | "decisionMarkdown">
  >;
  readonly glossary: ReadonlyArray<Pick<GlossaryTerm, "createdAt" | "updatedAt">>;
}

type CheckJob = Pick<JobLog, "jobKind" | "status" | "startedAt">;

/** The user starts each check, so the app tells whether the last one still covers the idea. */
export type ConsistencyState = "unchecked" | "outdated" | "fresh";

/** When the last finished check started. What changed later is not checked. */
export const lastCheckTime = (jobs: ReadonlyArray<CheckJob>): string | null =>
  jobs
    .filter(
      ({ jobKind, status }) =>
        (jobKind === "consistency" || jobKind === "export-regeneration") && status === "done",
    )
    .flatMap(({ startedAt }) => (startedAt === null ? [] : [startedAt]))
    .toSorted()
    .at(-1) ?? null;

export const consistencyStateOf = (
  { idea, questions, glossary }: CheckedContent,
  jobs: ReadonlyArray<CheckJob>,
): ConsistencyState => {
  const checkedAt = lastCheckTime(jobs);
  if (checkedAt === null) return "unchecked";
  const isChanged = [idea, ...productQuestions(questions), ...glossary].some(
    ({ createdAt, updatedAt }) => (updatedAt ?? createdAt) > checkedAt,
  );
  return isChanged ? "outdated" : "fresh";
};

/** Decisions that no check has seen yet. Without an earlier check there is nothing to compare. */
export const changedDecisionIds = (
  questions: ReadonlyArray<Pick<Question, "id" | "status" | "resolvedAt">>,
  jobs: ReadonlyArray<CheckJob>,
): string[] => {
  const checkedAt = lastCheckTime(jobs);
  if (checkedAt === null) return [];
  return questions
    .filter(
      ({ status, resolvedAt }) =>
        status === "resolved" && resolvedAt !== null && resolvedAt > checkedAt,
    )
    .map(({ id }) => id);
};
