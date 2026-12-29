import type { Conflict, Question } from "@/db/rows";
import { isMetaQuestion } from "@/features/questions/meta-question";
import { questionSource } from "./consistency-context";

/** The conflicts that wait for the user. A pair with a meta question is no conflict of the product. */
export const openConflicts = <C extends Pick<Conflict, "status" | "sourceA" | "sourceB">>(
  conflicts: ReadonlyArray<C>,
  questions: ReadonlyArray<Pick<Question, "id" | "title" | "decisionMarkdown">>,
): C[] => {
  const metaSources = new Set(questions.filter(isMetaQuestion).map(({ id }) => questionSource(id)));
  return conflicts.filter(
    ({ status, sourceA, sourceB }) =>
      status === "open" && !metaSources.has(sourceA) && !metaSources.has(sourceB),
  );
};
