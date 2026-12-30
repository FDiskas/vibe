import type { Question } from "@/db/rows";
import { parseSource } from "./conflict-source";

/** The accepted decision behind a source, or null when the source is none. */
export const acceptedDecision = (
  source: string,
  questions: ReadonlyArray<Question>,
): { readonly question: Question; readonly text: string } | null => {
  const parsed = parseSource(source);
  if (parsed.kind !== "question") return null;
  const question = questions.find(({ id }) => id === parsed.id);
  return question?.status === "resolved" && question.decisionMarkdown
    ? { question, text: question.decisionMarkdown }
    : null;
};
