import type { Db } from "@/db/evolu";
import { loadIdeaRows } from "@/db/queries";
import type { Conflict, Question } from "@/db/rows";
import {
  decideQuestion,
  setDecisionRole,
  type Decision,
} from "@/features/questions/question-store";
import { normalizeQuote } from "./claim";
import { settleConflict } from "./conflict-store";
import { replaceStatement } from "./replace-statement";
import { parseResolution, type AddedQuestion, type ReplacedDecision } from "./resolution";
import { acceptedDecision } from "./accepted-decision";

const resolutionOf = (conflict: Conflict, { id }: Pick<Question, "id">): AddedQuestion | null => {
  const resolution = parseResolution(conflict);
  return conflict.status === "turned-into-question" &&
    resolution?.kind === "question-added" &&
    resolution.questionId === id
    ? resolution
    : null;
};

interface AnsweredConflict {
  readonly conflict: Conflict;
  readonly resolution: AddedQuestion;
  readonly answer: string;
}

/** Changes each side that does not hold the answer yet. A later answer replaces the earlier one. */
const writeAnswer = async (
  db: Db,
  { conflict, resolution, answer }: AnsweredConflict,
): Promise<ReplacedDecision[]> => {
  const questions = await loadIdeaRows(db, "question", conflict.ideaId);
  const earlier = new Map(resolution.replaced.map((change) => [change.questionId, change]));
  const statements = new Map([
    [conflict.sourceA, conflict.statementA],
    [conflict.sourceB, conflict.statementB],
  ]);
  const replaced = new Map(earlier);
  for (const [source, statement] of statements) {
    const side = acceptedDecision(source, questions);
    if (!side) continue;
    const { question, text } = side;
    const change = earlier.get(question.id);
    // The user can edit the decision after the first answer. Then the newer text is the base.
    const before = change?.after === text ? change.before : text;
    if (!change && normalizeQuote(text).includes(normalizeQuote(answer))) continue;
    const after = replaceStatement(before, statement, answer);
    replaced.set(question.id, { questionId: question.id, before, after });
    if (after !== text) await decideQuestion(db, question, { markdown: after, source: "manual" });
  }
  return [...replaced.values()];
};

/**
 * Saves the answer of a question. The answer to "which statement is true" goes into the decisions
 * that contradicted each other. Without that it would be a third decision next to both of them.
 */
export const answerQuestion = async (
  db: Db,
  question: Question,
  decision: Decision,
): Promise<void> => {
  await decideQuestion(db, question, decision);
  const answer = decision.markdown.trim();
  if (!answer) return;
  for (const conflict of await loadIdeaRows(db, "conflict", question.ideaId)) {
    const resolution = resolutionOf(conflict, question);
    if (!resolution) continue;
    const replaced = await writeAnswer(db, { conflict, resolution, answer });
    settleConflict(db, conflict.id, {
      status: "turned-into-question",
      resolution: { ...resolution, replaced },
    });
    // With both decisions gone, only this question holds the answer.
    setDecisionRole(db, question.id, replaced.length > 0 ? "resolution" : null);
  }
};
