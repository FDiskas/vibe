import type { Conflict } from "@/db/rows";
import type { ConflictId } from "@/db/schema";
import { parseSource } from "./consistency-context";

export interface FoundConflict {
  readonly statementA: string;
  readonly statementB: string;
  readonly sourceA: string;
  readonly sourceB: string;
}

type StoredConflict = Pick<Conflict, "id" | "status" | keyof FoundConflict>;

export interface ConflictPlan {
  readonly added: FoundConflict[];
  readonly solvedIds: ConflictId[];
}

export function reviewReason({ sourceA, sourceB }: FoundConflict) {
  if ([sourceA, sourceB].some((source) => parseSource(source).kind === "unknown"))
    return "Nepavyko nustatyti vieno ar abiejų šaltinių. Patikrinkite teiginius ranka.";
  if (sourceA === sourceB)
    return "Abu teiginiai yra tame pačiame šaltinyje. Patikslinkite tekstą arba sukurkite klausimą.";
  return null;
}

function pairKey(conflict: FoundConflict) {
  const { sourceA, sourceB, statementA, statementB } = conflict;
  // Several independent contradictions can occur within one description.
  const sides = reviewReason(conflict)
    ? [JSON.stringify([sourceA, statementA]), JSON.stringify([sourceB, statementB])]
    : [sourceA, sourceB];
  return sides.toSorted().join("|");
}

/** Keeps known conflicts, adds new ones, and drops open ones that the new check no longer finds. */
export const planConflicts = (
  stored: ReadonlyArray<StoredConflict>,
  found: ReadonlyArray<FoundConflict>,
): ConflictPlan => {
  // An incomplete citation may refer to a previously reported conflict.
  const incomplete = found.some(({ sourceA, sourceB }) =>
    [sourceA, sourceB].includes("unverified"),
  );
  const knownPairs = new Set(stored.map(pairKey));
  const foundPairs = new Set(found.map(pairKey));
  const added = new Map<string, FoundConflict>();
  for (const conflict of found) {
    const key = pairKey(conflict);
    if (!knownPairs.has(key) && !added.has(key)) added.set(key, conflict);
  }
  return {
    added: [...added.values()],
    solvedIds: incomplete
      ? []
      : stored
          .filter((conflict) => conflict.status === "open" && !foundPairs.has(pairKey(conflict)))
          .map(({ id }) => id),
  };
};
