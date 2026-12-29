import type { Db } from "@/db/evolu";
import type { Conflict, GlossaryTerm, Question } from "@/db/rows";
import type { QuestionId } from "@/db/schema";
import { nowIso } from "@/db/values";
import { announce } from "@/features/automation/events";
import { addQuestion, decideQuestion } from "@/features/questions/question-store";
import { reviewReason } from "./conflict-plan";
import { dismissConflict, settleConflict } from "./conflict-store";
import { parseSource } from "./consistency-context";

const WHICH_IS_TRUE = "Kuris teiginys teisingas?";

export type ConflictSide = "A" | "B";

const sidesOf = ({ statementA, statementB, sourceA, sourceB }: Conflict, winner: ConflictSide) =>
  winner === "A"
    ? { winning: statementA.trim(), winningSource: sourceA, losingSource: sourceB }
    : { winning: statementB.trim(), winningSource: sourceB, losingSource: sourceA };

const addAnsweredQuestion = async (
  db: Db,
  { ideaId, statementA, statementB }: Conflict,
  decision: string,
): Promise<QuestionId> => {
  const questionId = await addQuestion(db, ideaId, {
    title: WHICH_IS_TRUE,
    bodyMarkdown: `- ${statementA}\n- ${statementB}`,
  });
  db.update("question", {
    id: questionId,
    status: "resolved",
    decisionMarkdown: decision,
    decisionSource: "manual",
    resolvedAt: nowIso(),
  });
  announce({ event: "decision-saved", ideaId });
  return questionId;
};

export interface ConflictRows {
  readonly questions: ReadonlyArray<Question>;
  readonly glossary: ReadonlyArray<GlossaryTerm>;
}

interface Choice extends ConflictRows {
  readonly conflict: Conflict;
  readonly winner: ConflictSide;
}

/**
 * Makes the chosen statement the only truth. A losing decision or term takes the winning text in
 * the same step. A losing description needs a decision, because decisions win over it. When no
 * text has to change, the pair counts as dismissed.
 */
export const chooseWinner = async (
  db: Db,
  { conflict, questions, glossary, winner }: Choice,
): Promise<void> => {
  if (reviewReason(conflict)) return;
  const { winning, winningSource, losingSource } = sidesOf(conflict, winner);
  const loser = parseSource(losingSource);
  if (loser.kind === "question") {
    const question = questions.find(({ id }) => id === loser.id);
    const before = question?.status === "resolved" ? question.decisionMarkdown : null;
    if (question && before && before.trim() !== winning) {
      const resolution = {
        kind: "decision-replaced",
        questionId: question.id,
        before,
        after: winning,
      } as const;
      settleConflict(db, conflict.id, { status: "resolved", resolution });
      await decideQuestion(db, question, { markdown: winning, source: "manual" });
      return;
    }
  } else if (loser.kind === "glossary") {
    const term = glossary.find(({ id }) => id === loser.id);
    if (term && term.definitionMarkdown.trim() !== winning) {
      const resolution = {
        kind: "definition-replaced",
        termId: term.id,
        before: term.definitionMarkdown,
        after: winning,
      } as const;
      settleConflict(db, conflict.id, { status: "resolved", resolution });
      db.update("glossaryTerm", { id: term.id, definitionMarkdown: winning, source: "manual" });
      return;
    }
  } else if (parseSource(winningSource).kind !== "question") {
    const questionId = await addAnsweredQuestion(db, conflict, winning);
    const resolution = { kind: "question-added", questionId, decision: winning } as const;
    settleConflict(db, conflict.id, { status: "resolved", resolution });
    return;
  }
  dismissConflict(db, conflict.id);
};

export const turnIntoQuestion = async (db: Db, conflict: Conflict): Promise<void> => {
  const questionId = await addQuestion(db, conflict.ideaId, {
    title: WHICH_IS_TRUE,
    bodyMarkdown: `Du teiginiai prieštarauja vienas kitam:\n\n- ${conflict.statementA}\n- ${conflict.statementB}`,
  });
  const resolution = { kind: "question-added", questionId, decision: null } as const;
  settleConflict(db, conflict.id, { status: "turned-into-question", resolution });
};
