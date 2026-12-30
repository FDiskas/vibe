import type { Db } from "@/db/evolu";
import { loadIdeaRows } from "@/db/queries";
import type { Question } from "@/db/rows";
import type { IdeaId } from "@/db/schema";
import { announce } from "@/features/automation/events";
import { loadIdea, saveIdeaState } from "@/features/board/idea-store";
import { answerQuestion } from "@/features/consistency/answer-question";
import { restoreAnswer, type Decision } from "./question-store";

type Undo = () => Promise<void>;

/** Remembers the decisions of an idea, so that everything one step changes can be taken back. */
const takeSnapshot = async (db: Db, ideaId: IdeaId): Promise<Undo> => {
  const [idea, questions, conflicts] = await Promise.all([
    loadIdea(db, ideaId),
    loadIdeaRows(db, "question", ideaId),
    loadIdeaRows(db, "conflict", ideaId),
  ]);
  return async () => {
    const current = new Map(
      (await loadIdeaRows(db, "question", ideaId)).map((question) => [question.id, question]),
    );
    for (const question of questions) {
      const now = current.get(question.id);
      const isChanged =
        now?.status !== question.status || now.decisionMarkdown !== question.decisionMarkdown;
      if (now && isChanged) await restoreAnswer(db, question);
    }
    for (const { id, status, resolutionJson } of conflicts)
      db.update("conflict", { id, status, resolutionJson });
    if (idea) {
      saveIdeaState(db, ideaId, idea);
      const { acceptedPromptStale, settledKey } = idea;
      db.update("idea", { id: ideaId, acceptedPromptStale, settledKey });
    }
    announce({ event: "inputs-changed", ideaId });
  };
};

/** Runs a change of the decisions and returns what takes it back. */
export const withUndo = async (
  db: Db,
  ideaId: IdeaId,
  change: () => Promise<unknown>,
): Promise<Undo> => {
  const undo = await takeSnapshot(db, ideaId);
  await change();
  return undo;
};

export const saveAnswer = (db: Db, question: Question, decision: Decision): Promise<Undo> =>
  withUndo(db, question.ideaId, () => answerQuestion(db, question, decision));
