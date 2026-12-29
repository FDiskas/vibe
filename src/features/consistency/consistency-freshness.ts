import type { GlossaryTerm, Idea, JobLog, Question } from "@/db/rows";

interface CheckedContent {
  readonly idea: Pick<Idea, "createdAt" | "updatedAt">;
  readonly questions: ReadonlyArray<Pick<Question, "createdAt" | "updatedAt">>;
  readonly glossary: ReadonlyArray<Pick<GlossaryTerm, "createdAt" | "updatedAt">>;
}

/** True when a finished check started after the last change of what it checks. */
export const isConsistencyFresh = (
  { idea, questions, glossary }: CheckedContent,
  jobs: ReadonlyArray<Pick<JobLog, "jobKind" | "status" | "startedAt">>,
): boolean => {
  const lastChange = [idea, ...questions, ...glossary]
    .map(({ createdAt, updatedAt }) => updatedAt ?? createdAt)
    .toSorted()
    .at(-1)!;
  return jobs.some(
    ({ jobKind, status, startedAt }) =>
      (jobKind === "consistency" || jobKind === "export-regeneration") &&
      status === "done" &&
      startedAt !== null &&
      startedAt >= lastChange,
  );
};
