import type { JobLog } from "@/db/rows";
import type { Tier } from "@/features/routing/policy";
import type { JobKind } from "@/shared/statuses";
import type { Tokens } from "./prices";

export interface Call {
  provider: string;
  model: string;
  tier: Tier;
  ms: number;
  at: string;
  usage?: Tokens | undefined;
  cost: number | null;
  version: string;
  reason?: string;
  hit?: boolean;
}
export const callsOf = ({ callsJson }: Pick<JobLog, "callsJson">): Call[] => {
  if (!callsJson) return [];
  try {
    const value = JSON.parse(callsJson);
    return Array.isArray(value)
      ? value.filter(
          (c) =>
            c &&
            typeof c.at === "string" &&
            typeof c.model === "string" &&
            (c.cost === null || Number.isFinite(c.cost)),
        )
      : [];
  } catch {
    return [];
  }
};
export const euro = (n: number | null) =>
  n === null
    ? "kaina nežinoma"
    : n === 0
      ? "0 €"
      : n < 0.000001
        ? "<0,000001 €"
        : n.toLocaleString("lt-LT", { minimumFractionDigits: 2, maximumFractionDigits: 6 }) + " €";
export const sum = (calls: Call[]) => calls.reduce((total, c) => total + (c.cost ?? 0), 0);
export const tally = (jobs: readonly JobLog[]) => {
  const calls = jobs.flatMap(callsOf);
  const unknown =
    calls.some((c) => c.cost === null) || jobs.some((j) => j.status === "done" && !j.callsJson);
  return { amount: sum(calls), unknown, known: calls.some((c) => c.cost !== null) };
};
export const totalOf = (jobs: readonly JobLog[]) => {
  const { amount, unknown, known } = tally(jobs);
  return unknown ? (known ? euro(amount) + " + ?" : "kaina nežinoma") : euro(amount);
};
export const recentEstimate = (jobs: readonly JobLog[], kind: JobKind, tier: Tier) => {
  if (tier === "local") return 0;
  const known = jobs
    .filter((j) => j.jobKind === kind)
    .flatMap(callsOf)
    .filter((c) => c.tier === tier && !c.hit && c.cost !== null)
    .toSorted((a, b) => b.at.localeCompare(a.at))
    .slice(0, 20);
  return known.length ? sum(known) / known.length : null;
};
export function accuracy(jobs: readonly JobLog[]) {
  let error = 0,
    count = 0;
  for (const job of jobs) {
    const calls = callsOf(job);
    if (
      !job.routeJson ||
      !calls.length ||
      calls.some((c) => c.cost === null) ||
      calls[0]?.tier === "local"
    )
      continue;
    try {
      const estimate = JSON.parse(job.routeJson)?.estimate;
      if (Number.isFinite(estimate)) {
        error += Math.abs(estimate - sum(calls));
        count++;
      }
    } catch {
      continue;
    }
  }
  return { count, mean: count ? error / count : null };
}
