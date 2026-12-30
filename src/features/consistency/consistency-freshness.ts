import type { JobLog, Question } from "@/db/rows";
import type { DecidedQuestion } from "@/features/ai/idea-context";
import { lastCheck } from "./check-record";
import { decisionSetVersion } from "./decision-set";

type CheckJob = Pick<JobLog, "jobKind" | "status" | "startedAt" | "queuedAt"> &
  Partial<Pick<JobLog, "resultJson">>;

/** The user starts each check, so the app tells whether the last one still covers the decisions. */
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

/** A new description or definition is no input of the check, so only a changed decision counts. */
export const consistencyStateOf = (
  questions: ReadonlyArray<DecidedQuestion>,
  jobs: ReadonlyArray<CheckJob>,
): ConsistencyState => {
  if (lastCheckTime(jobs) === null) return "unchecked";
  return lastCheck(jobs)?.version === decisionSetVersion(questions) ? "fresh" : "outdated";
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
