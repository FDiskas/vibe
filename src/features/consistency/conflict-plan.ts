import type { Conflict } from "@/db/rows";
import type { ConflictId } from "@/db/schema";
import type { Finding } from "./check-record";
import {
  isSameConflict,
  isSettled,
  uniqueConflicts,
  withoutSettled,
  type FoundConflict,
} from "./conflict-identity";
import { parseSource, UNVERIFIED_SOURCE } from "./conflict-source";

type StoredConflict = Pick<Conflict, "id" | "status" | "isUncertain"> & FoundConflict;

export interface ConflictPlan {
  readonly added: Finding[];
  readonly solvedIds: ConflictId[];
  /** Earlier questions to verify that the check is sure about now. */
  readonly confirmedIds: ConflictId[];
}

type Sources = Pick<FoundConflict, "sourceA" | "sourceB">;

export const hasUnknownSource = ({ sourceA, sourceB }: Sources): boolean =>
  [sourceA, sourceB].some((source) => parseSource(source).kind === "unknown");

export function reviewReason({ sourceA, sourceB }: Sources) {
  if (hasUnknownSource({ sourceA, sourceB }))
    return "Nepavyko nustatyti vieno ar abiejų šaltinių. Patikrinkite teiginius ranka.";
  if (sourceA === sourceB)
    return "Abu teiginiai yra tame pačiame šaltinyje. Patikslinkite tekstą arba sukurkite klausimą.";
  return null;
}

/** The check does not read the description and the glossary, so it cannot tell about them. */
const isAboutDecisions = ({ sourceA, sourceB }: FoundConflict): boolean =>
  [sourceA, sourceB].every((source) => {
    const { kind } = parseSource(source);
    return kind === "question" || kind === "unknown";
  });

/** Keeps known conflicts, adds new ones, and drops open ones that the new check no longer finds. */
export const planConflicts = (
  stored: ReadonlyArray<StoredConflict>,
  found: ReadonlyArray<Finding>,
): ConflictPlan => {
  const open = stored.filter((conflict) => !isSettled(conflict) && isAboutDecisions(conflict));
  const reported = uniqueConflicts(withoutSettled(found, stored));
  const matchOf = (conflict: FoundConflict) =>
    reported.find((other) => isSameConflict(conflict, other));
  // An incomplete citation may refer to a previously reported conflict.
  const isIncomplete = found.some(({ sourceA, sourceB }) =>
    [sourceA, sourceB].includes(UNVERIFIED_SOURCE),
  );
  return {
    added: reported.filter((conflict) => !open.some((other) => isSameConflict(other, conflict))),
    solvedIds: isIncomplete ? [] : open.filter((row) => !matchOf(row)).map(({ id }) => id),
    confirmedIds: open
      .filter((row) => row.isUncertain && matchOf(row)?.isUncertain === false)
      .map(({ id }) => id),
  };
};
