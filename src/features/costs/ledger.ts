import type { JobLog } from "@/db/rows";
import { checkRecordOf } from "@/features/consistency/check-record";
import { parseRoute, type Tier } from "@/features/routing/route";
import { plural } from "@/lib/plural";
import { DEFAULT_EUR_PER_USD } from "./exchange-rate";
import { euro } from "./money";
import { isFreeModel, type Tokens } from "./prices";

/** How a request limited the thoughts of the model. */
export interface CallThinking {
  budget: number;
  /** The setting that the provider got, for example "thinkingLevel: low". */
  control: string;
  /** The most tokens that the provider may generate, thoughts included. */
  outputCap: number;
}

export interface Call {
  provider: string;
  model: string;
  tier: Tier;
  ms: number;
  at: string;
  usage?: Tokens | undefined;
  /** The charge in dollars. Calls of older versions and prices in euros do not have it. */
  usd?: number;
  /** Euros at the rate of that day. */
  cost: number | null;
  /** The rate that made the euros out of the dollars. */
  eurPerUsd?: number;
  /** True when the cost comes from the price list, because the answer did not name it. */
  derived?: true;
  /** The company behind the router that ran the model. */
  endpoint?: string;
  version: string;
  reason?: string;
  thinking?: CallThinking;
  hit?: boolean;
}

type CostJob = Pick<JobLog, "callsJson"> & Partial<Pick<JobLog, "routeJson" | "resultJson">>;

const parseCalls = (callsJson: string | null): Call[] => {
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

/** Older rows hold a free model without a price, so the reader adds the 0 and changes no data. */
export const callsOf = (job: CostJob): Call[] => {
  const models = parseRoute(job)?.models;
  return parseCalls(job.callsJson).map((call) => {
    const isFree = isFreeModel(call.model) || isFreeModel(models?.[call.tier] ?? "");
    return call.cost === null && isFree ? { ...call, cost: 0 } : call;
  });
};

type Amount = Pick<Call, "usd" | "cost" | "eurPerUsd">;

/** Dollars follow the current rate. A call without them keeps the euros it was saved with. */
export const eurosOf = ({ usd, cost }: Amount, eurPerUsd: number): number | null =>
  usd === undefined ? cost : usd * eurPerUsd;

const dollarsOf = ({ usd, cost, eurPerUsd = DEFAULT_EUR_PER_USD }: Amount): number =>
  usd ?? (cost ?? 0) / eurPerUsd;

/** The known sum in dollars, which no exchange rate changes. */
export const dollarsOfJobs = (jobs: ReadonlyArray<JobLog>): number =>
  jobs.flatMap(callsOf).reduce((total, call) => total + dollarsOf(call), 0);

/** True when an earlier result answered the job, so no model ran. */
export const isFromCache = (job: CostJob): boolean => {
  const record = checkRecordOf(job);
  if (record?.check === "contradictions" && record.isRepeated) return true;
  const calls = callsOf(job);
  return calls.length > 0 && calls.every(({ hit }) => hit === true);
};

/** One line of the ledger. A finished job without saved calls stays visible as an unknown price. */
export type CostEntry = Pick<Call, "provider" | "at" | "cost">;

export const entriesOf = (job: JobLog, eurPerUsd: number): CostEntry[] =>
  job.status === "done" && !job.callsJson
    ? [{ provider: "Be kainos įrašo", at: job.queuedAt, cost: null }]
    : callsOf(job).map((call) => ({ ...call, cost: eurosOf(call, eurPerUsd) }));

export interface CostSum {
  /** The sum of the known prices in euros. */
  readonly known: number;
  /** How many prices are not known. */
  readonly unknown: number;
}

export const sumCosts = (entries: ReadonlyArray<Pick<Call, "cost">>): CostSum => ({
  known: entries.reduce((total, { cost }) => total + (cost ?? 0), 0),
  unknown: entries.filter(({ cost }) => cost === null).length,
});

const UNKNOWN_PRICES = {
  one: "nežinoma kaina",
  few: "nežinomos kainos",
  other: "nežinomų kainų",
};

/** Always the known sum, and next to it how much is missing. */
export const formatCost = ({ known, unknown }: CostSum): string =>
  unknown === 0 ? euro(known) : `${euro(known)} + ${plural(unknown, UNKNOWN_PRICES)}`;

/** One number for a card and a header. It still tells that a part of the price is unknown. */
export const formatShortCost = ({ known, unknown }: CostSum): string =>
  `DI ${euro(known)}${unknown > 0 ? " + nežinoma" : ""}`;

export const costOfJobs = (jobs: ReadonlyArray<JobLog>, eurPerUsd: number): CostSum =>
  sumCosts(jobs.flatMap((job) => entriesOf(job, eurPerUsd)));

export const totalOf = (jobs: ReadonlyArray<JobLog>, eurPerUsd: number): string =>
  formatCost(costOfJobs(jobs, eurPerUsd));

const DECISIONS = { one: "sprendimas", few: "sprendimai", other: "sprendimų" };

export const formatCostPerDecision = ({ known, unknown }: CostSum, decisions: number): string => {
  if (decisions === 0) return "dar nėra sprendimų";
  const missing = unknown > 0 ? " + nežinoma" : "";
  return `${euro(known / decisions)}${missing} (${plural(decisions, DECISIONS)})`;
};
