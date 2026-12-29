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
export interface Price {
  model: string;
  since: string;
  rates: Rates;
  write?: number | undefined;
  above?: number;
}
// Standard USD per million. Publish changes by appending an effective date.
// See README for the sources and the fixed accounting conversion.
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
export const eurPerDollar = 0.9;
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
/** True only for a model that is missing from the price table and has no rates of the user. */
export const isPriceMissing = (
  provider: ProviderId,
  model: string,
  { date, rates }: { readonly date: string; readonly rates: Readonly<Record<string, Rates>> },
): boolean =>
  !isFreeModel(model) &&
  !rates[rateKey(provider, model)] &&
  (provider === "custom" || !getPrice(model, date));

export function charge(
  provider: ProviderId,
  model: string,
  date: string,
  usage?: Tokens,
  custom?: Rates,
  table = prices,
) {
  if (isFreeModel(model)) return { cost: 0, version: "free" };
  const listed = provider === "custom" ? undefined : getPrice(model, date, usage?.input, table);
  const rates = custom ?? listed?.rates;
  const version = custom
    ? "EUR/" + date + "/" + custom.join("/")
    : listed
      ? "USD/" + listed.since + "/" + eurPerDollar
      : "unknown";
  if (!usage) return { cost: null, version };
  const { input, output, cached, writes = 0, usd } = usage;
  if (usd !== undefined && provider === "openrouter")
    return { cost: usd * eurPerDollar, version: "OpenRouter/USD/" + date + "/" + eurPerDollar };
  if (!rates) return { cost: null, version };
  const [standard, read, out] = rates;
  const write = custom ? standard : (listed?.write ?? standard);
  const amount =
    (Math.max(0, input - cached - writes) * standard +
      cached * read +
      writes * write +
      output * out) /
    1e6;
  return { cost: amount * (custom ? 1 : eurPerDollar), version };
}
