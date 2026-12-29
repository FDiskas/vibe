import type { JobLog } from "@/db/rows";
import { callsOf, type Call } from "@/features/costs/ledger";
import { JOB_KINDS } from "@/shared/statuses";

export interface ThoughtStats {
  /** Thoughts as a part of all tokens, or null when no call reported its tokens. */
  readonly share: number | null;
  /** Average per call that had a budget, or null when no call had one. */
  readonly average: number | null;
  readonly averageBudget: number | null;
  readonly isOverBudget: boolean;
}

export interface JobStats {
  readonly kind: JobLog["jobKind"];
  readonly runs: number;
  readonly failures: number;
  readonly averageDurationMs: number | null;
  readonly contextChars: number;
  readonly thoughts: ThoughtStats;
}

type FinishedJob = Pick<
  JobLog,
  "jobKind" | "status" | "durationMs" | "contextChars" | "callsJson" | "routeJson"
>;

const sum = (values: ReadonlyArray<number>): number =>
  values.reduce((total, value) => total + value, 0);

const average = (values: ReadonlyArray<number>): number | null =>
  values.length > 0 ? sum(values) / values.length : null;

/** Calls of older versions have no budget. They count in the share, but not against a budget. */
export const thoughtStatsOf = (
  calls: ReadonlyArray<Pick<Call, "usage" | "thinking">>,
): ThoughtStats => {
  const reported = calls.flatMap(({ usage, thinking }) =>
    usage
      ? [
          {
            all: usage.input + usage.output,
            thoughts: usage.reasoning ?? 0,
            budget: thinking?.budget,
          },
        ]
      : [],
  );
  const all = sum(reported.map((call) => call.all));
  const limited = reported.flatMap(({ thoughts, budget }) =>
    budget === undefined ? [] : [{ thoughts, budget }],
  );
  const averageThoughts = average(limited.map(({ thoughts }) => thoughts));
  const averageBudget = average(limited.map(({ budget }) => budget));
  return {
    share: all > 0 ? sum(reported.map(({ thoughts }) => thoughts)) / all : null,
    average: averageThoughts,
    averageBudget,
    isOverBudget: (averageThoughts ?? 0) > (averageBudget ?? Infinity),
  };
};

const summarizeJobs = (kind: JobLog["jobKind"], jobs: ReadonlyArray<FinishedJob>): JobStats => ({
  kind,
  runs: jobs.length,
  failures: jobs.filter(({ status }) => status === "failed" || status === "stuck").length,
  averageDurationMs: average(
    jobs.flatMap(({ durationMs }) => (durationMs === null ? [] : [durationMs])),
  ),
  contextChars: sum(jobs.map(({ contextChars }) => contextChars ?? 0)),
  thoughts: thoughtStatsOf(jobs.flatMap(callsOf).filter(({ hit }) => !hit)),
});

export const jobStatsByKind = (jobs: ReadonlyArray<FinishedJob>): JobStats[] =>
  ([...JOB_KINDS, "replay"] as const)
    .map((kind) =>
      summarizeJobs(
        kind,
        jobs.filter(({ jobKind }) => jobKind === kind),
      ),
    )
    .filter(({ runs }) => runs > 0);
