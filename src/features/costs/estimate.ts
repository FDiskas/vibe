import type { JobLog } from "@/db/rows";
import { JOB_LIMITS } from "@/features/routing/job-limits";
import { outputCap } from "@/features/ai/providers/thinking";
import { parseRoute, type Route } from "@/features/routing/route";
import type { ProviderId } from "@/shared/providers";
import type { JobKind } from "@/shared/statuses";
import { charge, type PricedCall, type Pricing } from "./charge";
import { callsOf, eurosOf, sumCosts, type Call } from "./ledger";
import { euro, formatCostRange, type Range } from "./money";
import { possiblePrices, rangeOf, snapshotAt } from "./price-snapshot";
import { costOf, isFreeModel, REJECTED, type Tokens } from "./prices";

const RECENT_CALLS = 20;
const FIRST_INPUT_TOKENS = 1500;
const FIRST_OUTPUT_TOKENS = 600;

/** Providers answer with a dated name of the same model, for example with "-2026-03-17". */
const isSameModel = (answered: string, requested: string) =>
  answered === requested || answered.startsWith(requested + "-");

const recentCalls = (jobs: ReadonlyArray<JobLog>, kind: JobKind): Call[] =>
  jobs
    .filter((job) => job.jobKind === kind)
    .flatMap(callsOf)
    .filter(({ hit, version }) => !hit && version !== REJECTED)
    .toSorted((a, b) => b.at.localeCompare(a.at));

const recentAverage = (
  calls: ReadonlyArray<Call>,
  { tier, models }: Pick<Route, "tier" | "models">,
  eurPerUsd: number,
): number | null => {
  const known = calls
    .filter((call) => call.tier === tier && isSameModel(call.model, models[tier]))
    .map((call) => ({ cost: eurosOf(call, eurPerUsd) }))
    .filter(({ cost }) => cost !== null)
    .slice(0, RECENT_CALLS);
  return known.length > 0 ? sumCosts(known).known / known.length : null;
};

/** The price before the click, in euros. Null only when the model has no price. */
export type PlannedPrice = Pick<Route, "estimate" | "estimateLow">;

/** The price of known tokens. It is a range when the providers of the model charge differently. */
export const planPrice = (call: PricedCall & { usage: Tokens }, pricing: Pricing): PlannedPrice => {
  const { provider, model, at, usage } = call;
  const snapshot =
    provider === "openrouter" && !isFreeModel(model)
      ? snapshotAt(pricing.snapshots, model, at)
      : undefined;
  if (!snapshot) return { estimate: charge(call, pricing).cost };
  const costs = possiblePrices(snapshot).map((price) => costOf(usage, price) * pricing.eurPerUsd);
  const { low, high } = rangeOf(costs);
  return { estimate: high, ...(low < high && { estimateLow: low }) };
};

/** The input of recent jobs, with its cached share when this model already told one. */
const expectedInput = (
  calls: ReadonlyArray<Call>,
  model: string,
): Pick<Tokens, "input" | "cached"> => {
  const reported = calls.flatMap((call) => (call.usage ? [{ ...call, usage: call.usage }] : []));
  const recent = reported.slice(0, RECENT_CALLS);
  if (recent.length === 0) return { input: FIRST_INPUT_TOKENS, cached: 0 };
  const input = recent.reduce((total, { usage }) => total + usage.input, 0) / recent.length;
  const ofModel = reported
    .filter((call) => isSameModel(call.model, model))
    .slice(0, RECENT_CALLS)
    .map(({ usage }) => usage);
  const sent = ofModel.reduce((total, usage) => total + usage.input, 0);
  const cached = ofModel.reduce((total, usage) => total + usage.cached, 0);
  return { input, cached: sent > 0 ? (input * cached) / sent : 0 };
};

interface EstimateInput {
  readonly kind: JobKind;
  readonly route: Route;
  readonly jobs: ReadonlyArray<JobLog>;
  readonly pricing: Pricing;
  readonly now: number;
}

/** The most that the provider may generate for the job, thoughts included. */
const outputCapOf = (kind: JobKind, provider: ProviderId, model: string): number => {
  const { answer, thinking } = JOB_LIMITS[kind];
  const credential = { provider, secret: "", baseUrl: null };
  return outputCap({ credential, model, maxTokens: answer, thinkingBudget: thinking });
};

/** The price that a button shows before the click. */
export const estimateCost = ({ kind, route, jobs, pricing, now }: EstimateInput): PlannedPrice => {
  const { tier, provider, models } = route;
  const model = models[tier];
  if (tier === "local" || isFreeModel(model)) return { estimate: 0 };
  const calls = recentCalls(jobs, kind);
  const at = new Date(now).toISOString();
  if (provider === "openrouter" && snapshotAt(pricing.snapshots, model, at)) {
    const usage = {
      ...expectedInput(calls, model),
      output: outputCapOf(kind, provider, model),
    };
    return planPrice({ provider, model, at, usage }, pricing);
  }
  const recent = recentAverage(calls, route, pricing.eurPerUsd);
  if (recent !== null || !provider) return { estimate: recent };
  const usage = {
    input: FIRST_INPUT_TOKENS,
    cached: 0,
    output: Math.min(FIRST_OUTPUT_TOKENS, JOB_LIMITS[kind].answer),
  };
  return planPrice({ provider, model, at, usage }, pricing);
};

export const describePrice = ({ estimate, estimateLow }: PlannedPrice): string => {
  if (estimate === null || estimate === 0) return euro(estimate);
  return estimateLow === undefined
    ? `apie ${euro(estimate)}`
    : `apie ${formatCostRange({ low: estimateLow, high: estimate })}`;
};

const distanceTo = ({ low, high }: Range, value: number): number =>
  Math.max(low - value, value - high, 0);

/** Compares finished jobs with the price that their button showed. */
export const estimateAccuracy = (
  jobs: ReadonlyArray<JobLog>,
): { readonly count: number; readonly mean: number | null } => {
  const errors = jobs.flatMap((job) => {
    const { estimate, estimateLow } = parseRoute(job) ?? {};
    const calls = callsOf(job);
    const { known, unknown } = sumCosts(calls);
    const isComparable =
      job.status === "done" && calls.length > 0 && unknown === 0 && typeof estimate === "number";
    return isComparable
      ? [distanceTo({ low: estimateLow ?? estimate, high: estimate }, known)]
      : [];
  });
  const total = errors.reduce((sum, error) => sum + error, 0);
  return { count: errors.length, mean: errors.length > 0 ? total / errors.length : null };
};
