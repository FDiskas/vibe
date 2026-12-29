import type { JobLog } from "@/db/rows";
import { JOB_LIMITS } from "@/features/routing/job-limits";
import { parseRoute, type Route } from "@/features/routing/route";
import type { Settings } from "@/features/settings/setting-store";
import type { JobKind } from "@/shared/statuses";
import { callsOf, euro, sumCosts, type Call } from "./ledger";
import { charge, isFreeModel, rateKey, REJECTED } from "./prices";

const RECENT_CALLS = 20;
const FIRST_INPUT_TOKENS = 1500;
const FIRST_OUTPUT_TOKENS = 600;

/** Providers answer with a dated name of the same model, for example with "-2026-03-17". */
const isSameModel = (answered: string, requested: string) =>
  answered === requested || answered.startsWith(requested + "-");

const recentAverage = (
  jobs: ReadonlyArray<JobLog>,
  kind: JobKind,
  { tier, models }: Pick<Route, "tier" | "models">,
): number | null => {
  const calls = jobs
    .filter((job) => job.jobKind === kind)
    .flatMap(callsOf)
    .filter(
      (call: Call) =>
        call.tier === tier &&
        !call.hit &&
        call.version !== REJECTED &&
        call.cost !== null &&
        isSameModel(call.model, models[tier]),
    )
    .toSorted((a, b) => b.at.localeCompare(a.at))
    .slice(0, RECENT_CALLS);
  return calls.length > 0 ? sumCosts(calls).known / calls.length : null;
};

interface EstimateInput {
  readonly kind: JobKind;
  readonly route: Route;
  readonly jobs: ReadonlyArray<JobLog>;
  readonly rates: Settings["rates"];
  readonly now: number;
}

/** The price that a button shows before the click. Null only when the model has no rates. */
export const estimateCost = ({ kind, route, jobs, rates, now }: EstimateInput): number | null => {
  const { tier, provider, models } = route;
  const model = models[tier];
  if (tier === "local" || isFreeModel(model)) return 0;
  const recent = recentAverage(jobs, kind, route);
  if (recent !== null || !provider) return recent;
  const usage = {
    input: FIRST_INPUT_TOKENS,
    cached: 0,
    output: Math.min(FIRST_OUTPUT_TOKENS, JOB_LIMITS[kind].answer),
  };
  const date = new Date(now).toISOString().slice(0, 10);
  return charge(provider, model, date, usage, rates[rateKey(provider, model)]).cost;
};

export const describePrice = (estimate: number | null): string =>
  estimate === null || estimate === 0 ? euro(estimate) : `apie ${euro(estimate)}`;

/** Compares finished jobs with the price that their button showed. */
export const estimateAccuracy = (
  jobs: ReadonlyArray<JobLog>,
): { readonly count: number; readonly mean: number | null } => {
  const errors = jobs.flatMap((job) => {
    const estimate = parseRoute(job)?.estimate;
    const calls = callsOf(job);
    const { known, unknown } = sumCosts(calls);
    const isComparable =
      job.status === "done" && calls.length > 0 && unknown === 0 && typeof estimate === "number";
    return isComparable ? [Math.abs(estimate - known)] : [];
  });
  const total = errors.reduce((sum, error) => sum + error, 0);
  return { count: errors.length, mean: errors.length > 0 ? total / errors.length : null };
};
