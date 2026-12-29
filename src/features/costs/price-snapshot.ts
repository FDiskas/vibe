import { z } from "zod";
import type { RowOf } from "@/db/rows";
import type { Range } from "./money";
import type { TokenPrice } from "./prices";

const amount = z.number().nonnegative();
export const tokenPriceSchema = z.object({
  rates: z.tuple([amount, amount, amount]),
  write: amount.optional(),
});

const quoteSchema = z.object({
  base: tokenPriceSchema,
  offers: z.array(tokenPriceSchema),
});

/** What a model costs at one moment. */
export interface PriceQuote {
  /** The price that the catalog names. */
  readonly base: TokenPrice;
  /** The different prices of the providers that serve the model. Empty when they are not known. */
  readonly offers: ReadonlyArray<TokenPrice>;
}

/** One version of the price of a model. A new price adds a version and never changes an old one. */
export interface PriceSnapshot extends PriceQuote {
  readonly model: string;
  readonly since: string;
}

const parseQuote = (quoteJson: string): PriceQuote | null => {
  try {
    const parsed = quoteSchema.safeParse(JSON.parse(quoteJson));
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
};

/** The oldest version comes first. A damaged row counts as missing. */
export const toSnapshots = (rows: ReadonlyArray<RowOf<"priceSnapshot">>): PriceSnapshot[] =>
  rows
    .flatMap(({ model, since, quoteJson }) => {
      const quote = parseQuote(quoteJson);
      return quote ? [{ model, since, ...quote }] : [];
    })
    .toSorted((a, b) => a.since.localeCompare(b.since));

/** The version in force at a moment. A moment before the first version gets the first one. */
export const snapshotAt = (
  snapshots: ReadonlyArray<PriceSnapshot>,
  model: string,
  at: string,
): PriceSnapshot | undefined => {
  const versions = snapshots.filter((snapshot) => snapshot.model === model);
  return versions.findLast(({ since }) => since <= at) ?? versions[0];
};

export const latestSnapshot = (
  snapshots: ReadonlyArray<PriceSnapshot>,
  model: string,
): PriceSnapshot | undefined => snapshots.findLast((snapshot) => snapshot.model === model);

/** Every price that a request can get. */
export const possiblePrices = ({ base, offers }: PriceQuote): ReadonlyArray<TokenPrice> =>
  offers.length > 0 ? offers : [base];

export const rangeOf = (values: ReadonlyArray<number>): Range => ({
  low: Math.min(...values),
  high: Math.max(...values),
});
