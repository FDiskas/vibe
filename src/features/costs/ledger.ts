import type { JobLog } from "@/db/rows";
import { parseRoute, type Tier } from "@/features/routing/route";
import { plural } from "@/lib/plural";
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
  cost: number | null;
  version: string;
  reason?: string;
  thinking?: CallThinking;
  hit?: boolean;
}

type CostJob = Pick<JobLog, "callsJson"> & Partial<Pick<JobLog, "routeJson">>;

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

/** True when an earlier result answered the job, so no model ran. */
export const isFromCache = (job: CostJob): boolean => {
  const calls = callsOf(job);
  return calls.length > 0 && calls.every(({ hit }) => hit === true);
};

/** One line of the ledger. A finished job without saved calls stays visible as an unknown price. */
export type CostEntry = Pick<Call, "provider" | "at" | "cost">;

export const entriesOf = (job: JobLog): CostEntry[] =>
  job.status === "done" && !job.callsJson
    ? [{ provider: "Be kainos įrašo", at: job.queuedAt, cost: null }]
    : callsOf(job);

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

export const euro = (n: number | null) =>
  n === null
    ? "kaina nežinoma"
    : n === 0
      ? "0 €"
      : n < 0.000001
        ? "<0,000001 €"
        : n.toLocaleString("lt-LT", { minimumFractionDigits: 2, maximumFractionDigits: 6 }) + " €";

const UNKNOWN_PRICES = {
  one: "nežinoma kaina",
  few: "nežinomos kainos",
  other: "nežinomų kainų",
};

/** Always the known sum, and next to it how much is missing. */
export const formatCost = ({ known, unknown }: CostSum): string =>
  unknown === 0 ? euro(known) : `${euro(known)} + ${plural(unknown, UNKNOWN_PRICES)}`;

export const costOfJobs = (jobs: ReadonlyArray<JobLog>): CostSum =>
  sumCosts(jobs.flatMap(entriesOf));

export const totalOf = (jobs: ReadonlyArray<JobLog>): string => formatCost(costOfJobs(jobs));

const DECISIONS = { one: "sprendimas", few: "sprendimai", other: "sprendimų" };

export const formatCostPerDecision = ({ known, unknown }: CostSum, decisions: number): string => {
  if (decisions === 0) return "dar nėra sprendimų";
  const missing = unknown > 0 ? " + nežinoma" : "";
  return `${euro(known / decisions)}${missing} (${plural(decisions, DECISIONS)})`;
};
