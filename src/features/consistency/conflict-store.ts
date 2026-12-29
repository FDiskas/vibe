import type { Db } from "@/db/evolu";
import { loadIdeaRows } from "@/db/queries";
import type { ConflictId, IdeaId } from "@/db/schema";
import { toFlag } from "@/db/values";
import type { FoundConflict } from "./conflict-identity";
import { planConflicts } from "./conflict-plan";
import type { Resolution } from "./resolution";

/** The user says that both statements hold. The pair never comes back for this idea. */
export const dismissConflict = (db: Db, id: ConflictId): void => {
  db.update("conflict", { id, status: "dismissed", resolutionJson: null });
};

export const reopenConflict = (db: Db, id: ConflictId): void => {
  db.update("conflict", { id, status: "open", resolutionJson: null });
};

/** Keeps what the resolution changed, so that the user can take it back. */
export const settleConflict = (
  db: Db,
  id: ConflictId,
  {
    status,
    resolution,
  }: {
    readonly status: "resolved" | "turned-into-question";
    readonly resolution: Resolution;
  },
): void => {
  db.update("conflict", { id, status, resolutionJson: JSON.stringify(resolution) });
};

export const applyFoundConflicts = async (
  db: Db,
  ideaId: IdeaId,
  found: ReadonlyArray<FoundConflict>,
): Promise<void> => {
  const plan = planConflicts(await loadIdeaRows(db, "conflict", ideaId), found);
  for (const { statementA, statementB, sourceA, sourceB } of plan.added)
    db.insert("conflict", { ideaId, status: "open", statementA, statementB, sourceA, sourceB });
  for (const id of plan.solvedIds) db.update("conflict", { id, isDeleted: toFlag(true) });
};
