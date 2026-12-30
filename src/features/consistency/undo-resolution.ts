import type { Db } from "@/db/evolu";
import type { Conflict, Question } from "@/db/rows";
import { cancelQuestion, decideQuestion } from "@/features/questions/question-store";
import { reopenConflict } from "./conflict-store";
import {
  parseResolution,
  type AddedQuestion,
  type ReplacedDecision,
  type Resolution,
} from "./resolution";
import type { ConflictRows } from "./resolve-conflict";

type Questions = ReadonlyArray<Question>;

const restoreDecision = async (
  db: Db,
  { questionId, before, after }: ReplacedDecision,
  questions: Questions,
): Promise<boolean> => {
  const question = questions.find(({ id }) => id === questionId);
  if (question?.status !== "resolved" || question.decisionMarkdown !== after) return false;
  await decideQuestion(db, question, { markdown: before, source: "manual" });
  return true;
};

const takeBackQuestion = async (
  db: Db,
  { questionId, decision, replaced }: AddedQuestion,
  questions: Questions,
): Promise<boolean> => {
  let isRestored = true;
  for (const change of replaced)
    isRestored = (await restoreDecision(db, change, questions)) && isRestored;
  const question = questions.find(({ id }) => id === questionId);
  if (!question || question.status === "cancelled") return false;
  if (replaced.length === 0 && question.decisionMarkdown !== decision) return false;
  await cancelQuestion(db, question);
  return isRestored;
};

/** Returns false when the user changed the text after the resolution. Then the newer text stays. */
const restoreText = async (
  db: Db,
  resolution: Resolution,
  { questions, glossary }: ConflictRows,
): Promise<boolean> => {
  switch (resolution.kind) {
    case "decision-replaced":
      return restoreDecision(db, resolution, questions);
    case "question-added":
      return takeBackQuestion(db, resolution, questions);
    // Only a check of an older version could cite the glossary.
    case "definition-replaced": {
      const { termId, before, after } = resolution;
      const term = glossary.find(({ id }) => id === termId);
      if (term?.definitionMarkdown !== after) return false;
      db.update("glossaryTerm", { id: term.id, definitionMarkdown: before, source: "manual" });
      return true;
    }
  }
};

/** Opens a settled conflict again and takes back what its resolution changed. */
export const undoResolution = async (
  db: Db,
  conflict: Conflict,
  rows: ConflictRows,
): Promise<{ readonly isTextRestored: boolean }> => {
  const resolution = parseResolution(conflict);
  reopenConflict(db, conflict.id);
  return { isTextRestored: resolution === null || (await restoreText(db, resolution, rows)) };
};
