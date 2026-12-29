import { idToIdBytes, sqliteTrue } from "@evolu/common";
import {
  LEGACY_IDEA_STATUSES,
  STORED_IDEA_STATUSES,
  type StoredIdeaStatus,
} from "@/shared/statuses";
import { createQuery, useQuery, type Db } from "./evolu";
import type { IdeaId } from "./schema";

const legacyIdeasQuery = createQuery((db) =>
  db
    .selectFrom("idea")
    .select("id")
    .where("status", "in", LEGACY_IDEA_STATUSES)
    .where("isDeleted", "is not", sqliteTrue),
);

/** True while the database still holds an idea with a status that the board no longer has. */
export const useHasLegacyIdeas = (): boolean => useQuery(legacyIdeasQuery).length > 0;

/** Every status that the idea ever had, from the newest. */
const statusHistoryQuery = (id: IdeaId) =>
  createQuery((db) =>
    db
      .selectFrom("evolu_history")
      .select("value")
      .where("table", "=", "idea")
      .where("id", "=", idToIdBytes(id))
      .where("column", "=", "status")
      .orderBy("timestamp", "desc"),
  );

export const loadStatusHistory = async (db: Db, id: IdeaId): Promise<StoredIdeaStatus[]> => {
  const rows = await db.loadQuery(statusHistoryQuery(id), { cache: false });
  return rows
    .map(({ value }) => STORED_IDEA_STATUSES.find((status) => status === value))
    .filter((status) => status !== undefined);
};
