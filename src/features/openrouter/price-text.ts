import { formatPriceRange, type Range } from "@/features/costs/money";
import { rangeOf } from "@/features/costs/price-snapshot";
import type { TokenPrice } from "@/features/costs/prices";

/** Places in the rates of a price. The cached input between them stays out of the short text. */
const INPUT = 0;
const OUTPUT = 2;
type Side = typeof INPUT | typeof OUTPUT;

const rangeOfSide = (prices: ReadonlyArray<TokenPrice>, side: Side, exchangeRate = 1): Range =>
  rangeOf(prices.map(({ rates }) => rates[side] * exchangeRate));

/** For example "0,02-0,06 $ / 1M įvestis · 0,14-0,37 $ / 1M išvestis". */
export const describeDollarPrices = (prices: ReadonlyArray<TokenPrice>): string =>
  [
    `${formatPriceRange(rangeOfSide(prices, INPUT), "$")} / 1M įvestis`,
    `${formatPriceRange(rangeOfSide(prices, OUTPUT), "$")} / 1M išvestis`,
  ].join(" · ");

/** The same prices in euros, in the same order. */
export const describeEuroPrices = (prices: ReadonlyArray<TokenPrice>, eurPerUsd: number): string =>
  ([INPUT, OUTPUT] as const)
    .map((side) => formatPriceRange(rangeOfSide(prices, side, eurPerUsd), "€"))
    .join(" · ");

const compactFormat = new Intl.NumberFormat("en", {
  notation: "compact",
  maximumFractionDigits: 1,
});

/** For example "128K" or "1M", as model makers write it. */
export const describeContext = (tokens: number): string =>
  `${compactFormat.format(tokens).replace(".", ",")} kontekstas`;

const LIMIT_LABELS: Record<string, string> = {
  prompt_tokens: "įvesties žetonai",
  completion_tokens: "išvesties žetonai",
};

export const describeLimits = (limits: Readonly<Record<string, string | number>>): string =>
  `Ribos: ${Object.entries(limits)
    .map(([name, value]) => `${LIMIT_LABELS[name] ?? name.replaceAll("_", " ")} ${value}`)
    .join(", ")}`;
