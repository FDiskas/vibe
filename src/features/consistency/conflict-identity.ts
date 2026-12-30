import type { Conflict } from "@/db/rows";
import { isSameClaim, isSameQuote } from "./claim";

export type FoundConflict = Pick<Conflict, "statementA" | "statementB" | "sourceA" | "sourceB">;
type Statements = Pick<FoundConflict, "statementA" | "statementB">;

/** One text cannot contradict itself. */
export const isSelfConflict = ({ statementA, statementB }: Statements): boolean =>
  isSameQuote(statementA, statementB);

const mirrored = (conflict: FoundConflict): FoundConflict => ({
  sourceA: conflict.sourceB,
  statementA: conflict.statementB,
  sourceB: conflict.sourceA,
  statementB: conflict.statementA,
});

const hasSameSources = (a: FoundConflict, b: FoundConflict): boolean =>
  a.sourceA === b.sourceA && a.sourceB === b.sourceB;

const hasSameClaims = (a: Statements, b: Statements): boolean =>
  isSameClaim(a.statementA, b.statementA) && isSameClaim(a.statementB, b.statementB);

/**
 * The same two decisions with the same two claims, in any order and in any wording. Stored sources
 * name the decisions, because the labels `Q1` move when a decision is added.
 */
export const isSameConflict = (a: FoundConflict, b: FoundConflict): boolean =>
  [b, mirrored(b)].some((other) => hasSameSources(a, other) && hasSameClaims(a, other));

type StoredIdentity = FoundConflict & Pick<Conflict, "status">;

export const isSettled = ({ status }: Pick<Conflict, "status">): boolean => status !== "open";

/**
 * Two claims that the user called compatible stay so in each decision. A resolution changed only
 * its own decision, so the same claim in another decision can still contradict.
 */
const settles = (stored: StoredIdentity, found: FoundConflict): boolean =>
  isSameConflict(stored, found) ||
  (stored.status === "dismissed" &&
    [found, mirrored(found)].some((other) => hasSameClaims(stored, other)));

/** Drops what the user already settled, also when the model reports it once more. */
export const withoutSettled = <Found extends FoundConflict>(
  found: ReadonlyArray<Found>,
  stored: ReadonlyArray<StoredIdentity>,
): Found[] => {
  const settled = stored.filter(isSettled);
  return found.filter((conflict) => !settled.some((earlier) => settles(earlier, conflict)));
};

/** Keeps the first of equal conflicts. */
export const uniqueConflicts = <Found extends FoundConflict>(
  found: ReadonlyArray<Found>,
): Found[] =>
  found.filter(
    (conflict, index) =>
      !found.slice(0, index).some((earlier) => isSameConflict(earlier, conflict)),
  );

export const hasSameConflicts = (
  a: ReadonlyArray<FoundConflict>,
  b: ReadonlyArray<FoundConflict>,
): boolean =>
  a.length === b.length &&
  a.every((conflict) => b.some((other) => isSameConflict(conflict, other)));
