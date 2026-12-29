import type { Db } from "@/db/evolu";
import type { Conflict } from "@/db/rows";
import { cancelQuestion, decideQuestion } from "@/features/questions/question-store";
import { reopenConflict } from "./conflict-store";
import { parseResolution, type Resolution } from "./resolution";
import type { ConflictRows } from "./resolve-conflict";

/** Returns false when the user changed the text after the resolution. Then the newer text stays. */
const restoreText = async (
  db: Db,
  resolution: Resolution,
  { questions, glossary }: ConflictRows,
): Promise<boolean> => {
  if (resolution.kind === "definition-replaced") {
    const { termId, before, after } = resolution;
    const term = glossary.find(({ id }) => id === termId);
    if (term?.definitionMarkdown !== after) return false;
    db.update("glossaryTerm", { id: term.id, definitionMarkdown: before, source: "manual" });
    return true;
  }
  const question = questions.find(({ id }) => id === resolution.questionId);
  if (!question) return false;
  if (resolution.kind === "decision-replaced") {
    const { before, after } = resolution;
    if (question.status !== "resolved" || question.decisionMarkdown !== after) return false;
    await decideQuestion(db, question, { markdown: before, source: "manual" });
    return true;
  }
  if (question.status === "cancelled" || question.decisionMarkdown !== resolution.decision)
    return false;
  await cancelQuestion(db, question);
  return true;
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
