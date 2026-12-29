import type { Conflict } from "@/db/rows";

export type FoundConflict = Pick<Conflict, "statementA" | "statementB" | "sourceA" | "sourceB">;

export const normalizeQuote = (text: string): string =>
  text.normalize("NFC").toLowerCase().replace(/\s+/g, " ").trim();

/** Signs inside a quote can carry its meaning, as in "< 5", so only the edges are ignored. */
const quoteKey = (statement: string): string =>
  normalizeQuote(statement)
    .replace(/^[\s"'„“”.,;:…]+|[\s"'„“”.,;:…]+$/gu, "")
    .trim();

/** One text cannot contradict itself. */
export const isSelfConflict = ({
  statementA,
  statementB,
}: Pick<FoundConflict, "statementA" | "statementB">): boolean =>
  quoteKey(statementA) === quoteKey(statementB);

/**
 * The two sources and the two quotes, each pair in any order, so a model that swaps them reports
 * the same conflict. A new text of a source makes a new conflict.
 */
export const conflictIdentity = ({
  sourceA,
  sourceB,
  statementA,
  statementB,
}: FoundConflict): string =>
  JSON.stringify([
    [sourceA, sourceB].toSorted(),
    [quoteKey(statementA), quoteKey(statementB)].toSorted(),
  ]);

type StoredIdentity = FoundConflict & Pick<Conflict, "status">;

export const isSettled = ({ status }: Pick<Conflict, "status">): boolean => status !== "open";

/** Drops what the user already settled, also when the model reports it once more. */
export const withoutSettled = <Found extends FoundConflict>(
  found: ReadonlyArray<Found>,
  stored: ReadonlyArray<StoredIdentity>,
): Found[] => {
  const settled = new Set(stored.filter(isSettled).map(conflictIdentity));
  return found.filter((conflict) => !settled.has(conflictIdentity(conflict)));
};
