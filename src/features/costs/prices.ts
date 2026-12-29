import type { ProviderId } from "@/shared/providers";

export interface Tokens {
  input: number;
  /** True when the provider left out the input, so it is the total without the output. */
  inputDerived?: true;
  output: number;
  cached: number;
  reasoning?: number | undefined;
  writes?: number | undefined;
  usd?: number | undefined;
}
export type Rates = [input: number, cached: number, output: number];
/** Prices for a million tokens. */
export interface TokenPrice {
  readonly rates: Rates;
  /** For tokens that go into the cache. Without it they cost as much as other input. */
  readonly write?: number | undefined;
}
export interface Price extends TokenPrice {
  model: string;
  since: string;
  above?: number;
}
// Standard USD per million. Publish changes by appending an effective date.
// OpenRouter models get their prices from its catalog. See README for the sources.
const since = "2026-12-01";
const price = (model: string, rates: Rates, write?: number): Price => ({
  model,
  since,
  rates,
  write,
});
export const prices: Price[] = [
  price("claude-opus-5-6", [4, 0.2, 20], 5),
  price("claude-sonnet-5-6", [2, 0.1, 10], 2.5),
  price("claude-haiku-5-5", [0.1, 0.01, 0.5], 0.125),
  price("claude-sonnet-4-6", [3, 0.3, 15], 3.75),
  price("claude-haiku-4-5", [1, 0.1, 5], 1.25),
  price("gpt-6.3-astra", [8, 0.4, 40], 10),
  { ...price("gpt-6.3-astra", [16, 0.8, 60], 20), above: 272000 },
  price("gpt-5.4-mini", [0.75, 0.075, 4.5]),
  price("gpt-4.1", [2, 0.5, 8]),
  price("gpt-4.1-mini", [0.4, 0.1, 1.6]),
  price("gemini-3.8-flash", [0.75, 0.075, 3.75]),
  { model: "gemini-3.8-flash", since: "2027-01-01", rates: [1.5, 0.15, 7.5] },
  price("gemini-3.1-flash-lite", [0.25, 0.025, 1.5]),
];
/** The version of a call that the provider refused, so its 0 € says nothing about the next one. */
export const REJECTED = "rejected";
/** A provider marks a model without a charge with this ending, so its price is always known. */
export const isFreeModel = (model: string) => /:free$/i.test(model);
export const rateKey = (provider: ProviderId, model: string) => provider + "/" + model;
export function getPrice(model: string, date: string, input = 0, table = prices) {
  const id = model.replace(/^.*\//, "").replace(/^(claude-\w+-\d+)\./, "$1-");
  return table
    .filter((p) => p.model === id && p.since <= date && input > (p.above ?? -1))
    .toSorted((a, b) => b.since.localeCompare(a.since) || (b.above ?? 0) - (a.above ?? 0))[0];
}
/** True only when the user has to enter a price. OpenRouter tells its prices by itself. */
export const isPriceMissing = (
  provider: ProviderId,
  model: string,
  { date, rates }: { readonly date: string; readonly rates: Readonly<Record<string, Rates>> },
): boolean =>
  provider !== "openrouter" &&
  !isFreeModel(model) &&
  !rates[rateKey(provider, model)] &&
  (provider === "custom" || !getPrice(model, date));

const TOKENS_PER_PRICE = 1e6;

/** The currency of the result is the currency of the prices. */
export const costOf = (
  { input, output, cached, writes = 0 }: Tokens,
  { rates: [standard, read, out], write = standard }: TokenPrice,
): number =>
  (Math.max(0, input - cached - writes) * standard +
    cached * read +
    writes * write +
    output * out) /
  TOKENS_PER_PRICE;
