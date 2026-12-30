import type { Db } from "@/db/evolu";
import type { Conflict, GlossaryTerm, Question } from "@/db/rows";
import { addQuestion, decideQuestion } from "@/features/questions/question-store";
import { reviewReason } from "./conflict-plan";
import { parseSource } from "./conflict-source";
import { dismissConflict, settleConflict } from "./conflict-store";
import { replaceStatement } from "./replace-statement";
import type { Resolution } from "./resolution";

const WHICH_IS_TRUE = "Kuris teiginys teisingas?";

export type ConflictSide = "A" | "B";

const sidesOf = ({ statementA, statementB, sourceB, sourceA }: Conflict, winner: ConflictSide) =>
  winner === "A"
    ? { winning: statementA, losing: statementB, losingSource: sourceB }
    : { winning: statementB, losing: statementA, losingSource: sourceA };

export interface ConflictRows {
  readonly questions: ReadonlyArray<Question>;
  readonly glossary: ReadonlyArray<GlossaryTerm>;
}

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
  if (reviewReason(conflict)) return;
  const { winning, losing, losingSource } = sidesOf(conflict, winner);
  const loser = acceptedDecision(losingSource, questions);
  const after = loser && replaceStatement(loser.text, losing, winning);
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
export const turnIntoQuestion = async (db: Db, conflict: Conflict): Promise<void> => {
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
};
