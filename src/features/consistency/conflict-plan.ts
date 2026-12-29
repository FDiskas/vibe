import type { Conflict } from "@/db/rows";
import type { ConflictId } from "@/db/schema";
import {
  conflictIdentity,
  isSettled,
  withoutSettled,
  type FoundConflict,
} from "./conflict-identity";
import { parseSource } from "./consistency-context";

type StoredConflict = Pick<Conflict, "id" | "status"> & FoundConflict;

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

/** Keeps known conflicts, adds new ones, and drops open ones that the new check no longer finds. */
export const planConflicts = (
  stored: ReadonlyArray<StoredConflict>,
  found: ReadonlyArray<FoundConflict>,
): ConflictPlan => {
  // An incomplete citation may refer to a previously reported conflict.
  const incomplete = found.some(({ sourceA, sourceB }) =>
    [sourceA, sourceB].includes("unverified"),
  );
  const open = stored.filter((conflict) => !isSettled(conflict));
  const known = new Set(open.map(conflictIdentity));
  const reported = withoutSettled(found, stored);
  const reportedIdentities = new Set(reported.map(conflictIdentity));
  const added: FoundConflict[] = [];
  for (const conflict of reported) {
    const identity = conflictIdentity(conflict);
    if (known.has(identity)) continue;
    known.add(identity);
    added.push(conflict);
  }
  return {
    added,
    solvedIds: incomplete
      ? []
      : open
          .filter((conflict) => !reportedIdentities.has(conflictIdentity(conflict)))
          .map(({ id }) => id),
  };
};
