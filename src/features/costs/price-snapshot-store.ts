import { createIdFromString } from "@evolu/common";
import type { Db } from "@/db/evolu";
import { nowIso } from "@/db/values";
import { latestSnapshot, type PriceQuote, type PriceSnapshot } from "./price-snapshot";
import type { TokenPrice } from "./prices";

const DATE_LENGTH = "2026-01-01".length;

export interface ObservedPrice {
  readonly model: string;
  readonly base: TokenPrice;
  /** Null when the prices of the providers could not be read. */
  readonly offers: ReadonlyArray<TokenPrice> | null;
}

/** Both sides come from `toTokenPrice`, so equal prices have an equal text. */
const isEqual = (a: unknown, b: unknown): boolean => JSON.stringify(a) === JSON.stringify(b);

/** The new version to save, or null while the last one still holds. */
export const nextQuote = (
  latest: PriceSnapshot | undefined,
  { base, offers }: ObservedPrice,
): PriceQuote | null => {
  const isBaseEqual = latest !== undefined && isEqual(latest.base, base);
  const areOffersEqual = offers === null || isEqual(latest?.offers, offers);
  return isBaseEqual && areOffersEqual ? null : { base, offers: offers ?? [] };
};

export const recordPrice = (
  db: Db,
  snapshots: ReadonlyArray<PriceSnapshot>,
  observed: ObservedPrice,
): void => {
  const { model } = observed;
  const quote = nextQuote(latestSnapshot(snapshots, model), observed);
  if (!quote) return;
  const since = nowIso();
  const quoteJson = JSON.stringify(quote);
  const day = since.slice(0, DATE_LENGTH);
  db.upsert("priceSnapshot", {
    // Two devices that see the same price on the same day write the same row.
    id: createIdFromString<"PriceSnapshot">(`price:${model}:${day}:${quoteJson}`),
    model,
    since,
    quoteJson,
  });
};
