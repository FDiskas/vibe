import type { Conflict } from "@/db/rows";
import type { ConflictId } from "@/db/schema";

export interface FoundConflict {
  readonly statementA: string;
  readonly statementB: string;
  readonly sourceA: string;
  readonly sourceB: string;
}

type StoredConflict = Pick<Conflict, "id" | "sourceA" | "sourceB" | "status">;

export interface ConflictPlan {
  readonly added: FoundConflict[];
  readonly solvedIds: ConflictId[];
}

const pairKey = ({ sourceA, sourceB }: Pick<FoundConflict, "sourceA" | "sourceB">): string =>
  [sourceA, sourceB].toSorted().join("|");

/** Keeps known conflicts, adds new ones, and drops open ones that the new check no longer finds. */
export const planConflicts = (
  stored: ReadonlyArray<StoredConflict>,
  found: ReadonlyArray<FoundConflict>,
): ConflictPlan => {
  const knownPairs = new Set(stored.map(pairKey));
  const foundPairs = new Set(found.map(pairKey));
  const added = new Map<string, FoundConflict>();
  for (const conflict of found) {
    const key = pairKey(conflict);
    if (!knownPairs.has(key) && !added.has(key)) added.set(key, conflict);
  }
  return {
    added: [...added.values()],
    solvedIds: stored
      .filter((conflict) => conflict.status === "open" && !foundPairs.has(pairKey(conflict)))
      .map(({ id }) => id),
  };
};
