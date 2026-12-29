import type { Db } from "@/db/evolu";
import type { Conflict, Question } from "@/db/rows";
import type { GlossaryTermId } from "@/db/schema";
import { announce } from "@/features/automation/events";
import { addQuestion, decideQuestion } from "@/features/questions/question-store";
import { reviewReason } from "./conflict-plan";
import { setConflictStatus } from "./conflict-store";
import { parseSource } from "./consistency-context";

export type ConflictSide = "A" | "B";

const sidesOf = ({ statementA, statementB, sourceA, sourceB }: Conflict, winner: ConflictSide) =>
  winner === "A"
    ? { winning: statementA, winningSource: sourceA, losingSource: sourceB }
    : { winning: statementB, winningSource: sourceB, losingSource: sourceA };

/**
 * Makes the chosen statement the only truth. A losing decision or term takes the
 * winning text. A losing description needs a decision, because decisions win over it.
 */
export const chooseWinner = async (
  db: Db,
  {
    conflict,
    questions,
    winner,
  }: {
    readonly conflict: Conflict;
    readonly questions: ReadonlyArray<Question>;
    readonly winner: ConflictSide;
  },
): Promise<void> => {
  if (reviewReason(conflict)) return;
  const { winning, winningSource, losingSource } = sidesOf(conflict, winner);
  setConflictStatus(db, conflict.id, "dismissed");
  const loser = parseSource(losingSource);
  if (loser.kind === "question") {
    const question = questions.find(({ id }) => id === loser.id);
    if (question)
      await decideQuestion(db, question, {
        markdown: winning,
        source: "manual",
      });
  } else if (loser.kind === "glossary") {
    db.update("glossaryTerm", {
      id: loser.id as GlossaryTermId,
      definitionMarkdown: winning,
      source: "manual",
    });
  } else if (parseSource(winningSource).kind !== "question") {
    const questionId = await addQuestion(db, conflict.ideaId, {
      title: "Kuris teiginys teisingas?",
      bodyMarkdown: `- ${conflict.statementA}\n- ${conflict.statementB}`,
    });
    db.update("question", {
      id: questionId,
      status: "resolved",
      decisionMarkdown: winning,
      decisionSource: "manual",
      resolvedAt: new Date().toISOString(),
    });
    announce({ event: "decision-saved", ideaId: conflict.ideaId });
  }
};

export const turnIntoQuestion = async (db: Db, conflict: Conflict): Promise<void> => {
  setConflictStatus(db, conflict.id, "turned-into-question");
  await addQuestion(db, conflict.ideaId, {
    title: "Kuris teiginys teisingas?",
    bodyMarkdown: `Du teiginiai prieštarauja vienas kitam:\n\n- ${conflict.statementA}\n- ${conflict.statementB}`,
  });
};
