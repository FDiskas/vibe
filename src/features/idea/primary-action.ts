import type { Idea, JobLog, Question } from "@/db/rows";
import { foundIn } from "@/features/jobs/job-note";

/** The one next step of an idea. */
export type PrimaryAction =
  "restore" | "discuss" | "answer" | "ask" | "prepare" | "export" | "verify";

interface PrimaryActionInput {
  readonly idea: Pick<Idea, "status" | "isArchived">;
  readonly questions: ReadonlyArray<Pick<Question, "status" | "createdAt">>;
  readonly jobs: ReadonlyArray<Pick<JobLog, "jobKind" | "status" | "note" | "queuedAt">>;
}

const isQuestionJob = ({ jobKind }: Pick<JobLog, "jobKind">): boolean =>
  jobKind === "question-generation" || jobKind === "question-batch";

/** True when the last look for a question found none, and nobody added one since then. */
const areQuestionsClosed = ({ questions, jobs }: PrimaryActionInput): boolean => {
  const latest = jobs
    .filter(isQuestionJob)
    .toSorted((a, b) => a.queuedAt.localeCompare(b.queuedAt))
    .at(-1);
  if (!latest || latest.status !== "done" || foundIn(latest.note) !== 0) return false;
  return questions.every(({ createdAt }) => createdAt <= latest.queuedAt);
};

export const primaryActionOf = (input: PrimaryActionInput): PrimaryAction => {
  const { idea, questions } = input;
  if (idea.isArchived) return "restore";
  switch (idea.status) {
    case "idea":
      return "discuss";
    case "questions":
      if (questions.some(({ status }) => status === "open")) return "answer";
      return areQuestionsClosed(input) ? "prepare" : "ask";
    case "ready":
      return "export";
    case "done":
      return "verify";
  }
};
