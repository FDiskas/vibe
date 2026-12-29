import type { ProviderId } from "@/shared/providers";
import { snapshotAt, type PriceSnapshot } from "./price-snapshot";
import {
  costOf,
  getPrice,
  isFreeModel,
  prices,
  rateKey,
  type Price,
  type Rates,
  type Tokens,
} from "./prices";

/** Everything that decides the price of a call, besides the call itself. */
export interface Pricing {
  /** Euros for a million tokens, which the user entered. */
  readonly rates: Readonly<Record<string, Rates>>;
  readonly snapshots: ReadonlyArray<PriceSnapshot>;
  readonly eurPerUsd: number;
}

export interface PricedCall {
  readonly provider: ProviderId;
  readonly model: string;
  readonly at: string;
  readonly usage?: Tokens | undefined;
}

export interface Charge {
  /** The amount that never changes. Missing when the user gave the price in euros. */
  readonly usd?: number;
  /** Euros at the rate of that day. */
  readonly cost: number | null;
  readonly eurPerUsd?: number;
  readonly version: string;
  /** True when OpenRouter did not tell the cost, so it comes from its price list. */
  readonly derived?: true;
}

const DATE_LENGTH = "2026-01-01".length;
const UNKNOWN: Charge = { cost: null, version: "unknown" };

const chargeOpenRouter = (
  { model, at, usage }: PricedCall,
  { snapshots, eurPerUsd }: Pricing,
): Charge | null => {
  const snapshot = snapshotAt(snapshots, model, at);
  const list = snapshot ? `OpenRouter/${snapshot.since}` : "OpenRouter";
  if (usage?.usd !== undefined) {
    const { usd } = usage;
    return { usd, cost: usd * eurPerUsd, eurPerUsd, version: `${list}/usage.cost` };
  }
  if (!usage || !snapshot) return null;
  const usd = costOf(usage, snapshot.base);
  return { usd, cost: usd * eurPerUsd, eurPerUsd, version: list, derived: true };
};

/** What a call cost. An unknown usage or an unknown price gives null, never 0. */
export const charge = (call: PricedCall, pricing: Pricing, table: Price[] = prices): Charge => {
  const { provider, model, at, usage } = call;
  if (isFreeModel(model)) return { usd: 0, cost: 0, version: "free" };
  const isOpenRouter = provider === "openrouter";
  const reported = isOpenRouter ? chargeOpenRouter(call, pricing) : null;
  if (reported) return reported;
  if (!usage) return UNKNOWN;

  const { rates, eurPerUsd } = pricing;
  const date = at.slice(0, DATE_LENGTH);
  const custom = rates[rateKey(provider, model)];
  if (custom)
    return {
      cost: costOf(usage, { rates: custom }),
      eurPerUsd,
      version: `EUR/${date}/${custom.join("/")}`,
    };
  const listed = provider === "custom" ? undefined : getPrice(model, date, usage.input, table);
  if (!listed) return UNKNOWN;
  const usd = costOf(usage, listed);
  return {
    usd,
    cost: usd * eurPerUsd,
    eurPerUsd,
    version: `USD/${listed.since}`,
    ...(isOpenRouter && { derived: true }),
  };
};
