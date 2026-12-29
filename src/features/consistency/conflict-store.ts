import type { Db } from "@/db/evolu";
import { loadIdeaRows } from "@/db/queries";
import type { Conflict, Question } from "@/db/rows";
import type { ConflictId, IdeaId } from "@/db/schema";
import { toFlag } from "@/db/values";
import type { ConflictStatus } from "@/shared/statuses";
import { planConflicts, type FoundConflict } from "./conflict-plan";
import { parseSource } from "./consistency-context";

export const setConflictStatus = (db: Db, id: ConflictId, status: ConflictStatus): void => {
  db.update("conflict", { id, status });
};

export const applyFoundConflicts = async (
  db: Db,
  ideaId: IdeaId,
  found: ReadonlyArray<FoundConflict>,
): Promise<void> => {
  const plan = planConflicts(await loadIdeaRows(db, "conflict", ideaId), found);
  for (const conflict of plan.added) db.insert("conflict", { ideaId, status: "open", ...conflict });
  for (const id of plan.solvedIds) db.update("conflict", { id, isDeleted: toFlag(true) });
};

const mentionsQuestion = ({ sourceA, sourceB }: Conflict, questionId: string): boolean =>
  [sourceA, sourceB].some((source) => {
    const parsed = parseSource(source);
    return parsed.kind === "question" && parsed.id === questionId;
  });

/** A dismissal belongs to the old wording, so a changed decision must be checked again. */
export const forgetDismissedConflicts = async (
  db: Db,
  { id: questionId, ideaId }: Pick<Question, "id" | "ideaId">,
): Promise<void> => {
  const conflicts = await loadIdeaRows(db, "conflict", ideaId);
  for (const conflict of conflicts) {
    if (conflict.status !== "open" && mentionsQuestion(conflict, questionId)) {
      db.update("conflict", { id: conflict.id, isDeleted: toFlag(true) });
    }
  }
};
