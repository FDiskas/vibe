import { FiniteNumber, sqliteFalse, sqliteTrue } from "@evolu/common";
import { generateKeyBetween } from "fractional-indexing";

export const toNumber = (value: number) => FiniteNumber.orThrow(value);
export const toFlag = (value: boolean) => (value ? sqliteTrue : sqliteFalse);
export const nowIso = (): string => new Date().toISOString();

interface Positioned {
  readonly position: string;
}

/** Plain code-unit order, which fractional index keys require. */
export const comparePositions = (a: Positioned, b: Positioned): number => {
  if (a.position === b.position) return 0;
  return a.position < b.position ? -1 : 1;
};

export const positionBetween = (before: string | null, after: string | null): string =>
  // Two devices can create equal keys while offline. An open end keeps the new key valid.
  generateKeyBetween(before, before !== null && after !== null && before >= after ? null : after);

export const lastPosition = (items: ReadonlyArray<Positioned>): string =>
  positionBetween(items.toSorted(comparePositions).at(-1)?.position ?? null, null);
