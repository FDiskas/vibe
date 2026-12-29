import type { JobLog } from "@/db/rows";
import type { ProviderId } from "@/shared/providers";

export const TIERS = ["local", "cheap", "main"] as const;
export type Tier = (typeof TIERS)[number];
export const tiers = { local: "Lokalus", cheap: "Pigus", main: "Pagrindinis" };

/** What a next request must correct. It needs its own click, because it can cost money. */
export interface FollowUp {
  /** The tier that gave the answer to correct. */
  tier: Tier;
  reason: string;
  correction: string;
  withoutReasoning: boolean;
}

/** The tier, the model and the price that the user saw. A job never leaves them by itself. */
export interface Route {
  tier: Tier;
  models: Record<Tier, string>;
  provider: ProviderId | null;
  language: "lt" | "en";
  reasons: string[];
  /** Euros. The highest price when providers charge differently. */
  estimate: number | null;
  /** The lowest price, only when it differs from the highest one. */
  estimateLow?: number;
  /** Set when an event started the job, and not a click. */
  automatic?: boolean;
  /** The failed attempt that this job corrects. */
  repair?: FollowUp;
  /** What the next job can correct after this one failed. */
  followUp?: FollowUp;
}

export const parseRoute = ({ routeJson }: Partial<Pick<JobLog, "routeJson">>): Route | null => {
  if (!routeJson) return null;
  try {
    const route: unknown = JSON.parse(routeJson);
    return typeof route === "object" ? (route as Route | null) : null;
  } catch {
    return null;
  }
};

/**
 * A rejected local answer gets one corrected attempt. After that only another model or another
 * input can help, because a local model answers the same input in the same way.
 */
export const isLocalRetryUsed = (
  job: Pick<JobLog, "errorName"> & Partial<Pick<JobLog, "routeJson">>,
  localModel: string,
): boolean => {
  const route = parseRoute(job);
  if (route?.tier !== "local" || route.models.local !== localModel) return false;
  const isRepeat = job.errorName === "RepeatedFailureError";
  const isFailedRepair = job.errorName === "InvalidAiAnswerError" && route.repair?.tier === "local";
  return isRepeat || isFailedRepair;
};

export const isAutomatic = (job: Partial<Pick<JobLog, "routeJson">>): boolean =>
  parseRoute(job)?.automatic === true;

/** A row without a saved route is older than local models, so it used an API. */
export const isPaidJob = (job: Partial<Pick<JobLog, "routeJson">>): boolean =>
  parseRoute(job)?.tier !== "local";
