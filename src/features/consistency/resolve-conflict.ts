import type { Db } from "@/db/evolu";
import { loadIdeaRows } from "@/db/queries";
import type { Conflict, GlossaryTerm, Question } from "@/db/rows";
import type { QuestionId } from "@/db/schema";
import { addQuestion, decideQuestion } from "@/features/questions/question-store";
import { acceptedDecision } from "./accepted-decision";
import { hasUnknownSource } from "./conflict-plan";
import { answerQuestion } from "./answer-question";
import { dismissConflict, settleConflict } from "./conflict-store";
import { replaceStatement } from "./replace-statement";
import type { Resolution } from "./resolution";
import { withoutStatement } from "./without-statement";
import type { ConflictSide } from "@/shared/statuses";

const WHICH_IS_TRUE = "Kuris teiginys teisingas?";

const sidesOf = ({ statementA, statementB, sourceB, sourceA }: Conflict, winner: ConflictSide) =>
  winner === "A"
    ? { winning: statementA, losing: statementB, losingSource: sourceB }
    : { winning: statementB, losing: statementA, losingSource: sourceA };

export interface ConflictRows {
  readonly questions: ReadonlyArray<Question>;
  readonly glossary: ReadonlyArray<GlossaryTerm>;
}

interface Choice extends Pick<ConflictRows, "questions"> {
  readonly conflict: Conflict;
  readonly winner: ConflictSide;
}

/**
 * Makes the chosen statement the only truth: the losing decision takes it in the same step, so the
 * decisions themselves stop to contradict. When no text has to change, the pair counts as dismissed.
 */
export const chooseWinner = async (
  db: Db,
  { conflict, questions, winner }: Choice,
): Promise<void> => {
  if (hasUnknownSource(conflict)) return;
  const { winning, losing, losingSource } = sidesOf(conflict, winner);
  const loser = acceptedDecision(losingSource, questions);
  // Both statements can stand in one decision. Then it only loses the false one.
  const isOneDecision = conflict.sourceA === conflict.sourceB;
  const after =
    loser &&
    (isOneDecision
      ? withoutStatement(loser.text, losing) || winning.trim()
      : replaceStatement(loser.text, losing, winning));
  if (!loser || !after || after === loser.text.trim()) {
    dismissConflict(db, conflict.id);
    return;
  }
  const resolution = {
    kind: "decision-replaced",
    questionId: loser.question.id,
    before: loser.text,
    after,
  } as const;
  settleConflict(db, conflict.id, { status: "resolved", resolution });
  await decideQuestion(db, loser.question, { markdown: after, source: "manual" });
};

/** The answer goes into both decisions later, see `answerQuestion`. */
export const turnIntoQuestion = async (db: Db, conflict: Conflict): Promise<QuestionId> => {
  const questionId = await addQuestion(db, conflict.ideaId, {
    title: WHICH_IS_TRUE,
    bodyMarkdown: `Du teiginiai prieštarauja vienas kitam:\n\n- ${conflict.statementA}\n- ${conflict.statementB}`,
  });
  const resolution: Resolution = {
    kind: "question-added",
    questionId,
    decision: null,
    replaced: [],
  };
  settleConflict(db, conflict.id, { status: "turned-into-question", resolution });
  return questionId;
};

/** Neither statement is right. The user's own words replace both of them. */
export const resolveInOwnWords = async (
  db: Db,
  conflict: Conflict,
  statement: string,
): Promise<void> => {
  const questionId = await turnIntoQuestion(db, conflict);
  const questions = await loadIdeaRows(db, "question", conflict.ideaId);
  const question = questions.find(({ id }) => id === questionId);
  if (question) await answerQuestion(db, question, { markdown: statement, source: "manual" });
};
