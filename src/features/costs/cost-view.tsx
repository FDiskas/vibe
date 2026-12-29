import type { JobLog, Question } from "@/db/rows";
import { resolvedQuestions } from "@/features/ai/idea-context";
import { JOB_KIND_LABELS } from "@/features/jobs/job-view";
import { parseRoute, tiers } from "@/features/routing/route";
import { formatResponseTime } from "@/lib/format";
import {
  callsOf,
  costOfJobs,
  eurosOf,
  formatCost,
  formatCostPerDecision,
  totalOf,
  type Call,
  type CostSum,
} from "./ledger";
import { dollar, euro } from "./money";
import { describeRate } from "./rate-text";
import { DERIVED_FROM_LIST_NOTE, describeThinking, describeTokens } from "./token-text";

export function Reasons({ job }: { job: JobLog }) {
  const calls = callsOf(job);
  const repairedTier = parseRoute(job)?.repair?.tier;
  const reasons = [
    ...new Set(
      calls.flatMap(({ reason, tier }, i) => {
        if (!reason) return [];
        const earlierTier = calls[i - 1]?.tier ?? repairedTier;
        const label = earlierTier === tier ? "Pakartota" : "Pakopa pakeista";
        return [label + " · " + reason];
      }),
    ),
  ];
  if (!reasons.length) return null;
  return (
    <div className="flex flex-wrap gap-1">
      {reasons.map((reason) => (
        <span
          key={reason}
          className="rounded-md bg-warning px-2 py-1 text-xs text-warning-foreground"
        >
          {reason}
        </span>
      ))}
    </div>
  );
}
/** Dollars are what the provider charged. The euros next to them follow the current rate. */
const describeCost = (call: Call, eurPerUsd: number): string => {
  const { usd, cost, derived } = call;
  const amounts = [...(usd ? [dollar(usd)] : []), euro(eurosOf(call, eurPerUsd))].join(" · ");
  return derived && cost !== null ? `${amounts} (${DERIVED_FROM_LIST_NOTE})` : amounts;
};

const describeSource = ({ hit, version, eurPerUsd }: Call): string => {
  if (hit) return "Atsakymas iš talpyklos";
  const rate = eurPerUsd === undefined ? "" : ` · darbo metu ${describeRate(eurPerUsd)}`;
  return `Tarifas · ${version}${rate}`;
};

interface CallCostsProps {
  readonly job: JobLog;
  readonly eurPerUsd: number;
}

export const CallCosts = ({ job, eurPerUsd }: CallCostsProps) =>
  callsOf(job).map((call, index) => {
    const { at, tier, provider, endpoint, model, ms, usage, thinking } = call;
    return (
      <div
        key={at + index}
        className="grid min-w-0 gap-1 border-l-2 border-primary/50 pl-3 text-xs tabular-nums [overflow-wrap:anywhere]"
      >
        <strong>
          {tiers[tier]} · {provider} / {model}
          {endpoint && ` · ${endpoint}`} · {describeCost(call, eurPerUsd)} ·{" "}
          {formatResponseTime(ms)}
        </strong>
        {usage && <span>{describeTokens(usage)}</span>}
        {thinking && <span>{describeThinking(thinking)}</span>}
        <span className="text-muted-foreground">{describeSource(call)}</span>
      </div>
    );
  });

const CostRow = ({ name, cost }: { readonly name: string; readonly cost: string }) => (
  <div className="flex justify-between gap-2">
    <dt className="min-w-0 [overflow-wrap:anywhere]">{name}</dt>
    <dd className="text-right">{cost}</dd>
  </div>
);

export const countDecisions = (questions: ReadonlyArray<Question>): number =>
  resolvedQuestions(questions).length;

export const labelCostPerDecision = ({ unknown }: CostSum, decisions: number): string =>
  `Vienam priimtam sprendimui${unknown > 0 && decisions > 0 ? " · dalinė suma" : ""}`;

interface IdeaCostsProps {
  readonly jobs: ReadonlyArray<JobLog>;
  readonly questions: ReadonlyArray<Question>;
  readonly eurPerUsd: number;
}

export const IdeaCosts = ({ jobs, questions, eurPerUsd }: IdeaCostsProps) => {
  const total = costOfJobs(jobs, eurPerUsd);
  const decisions = countDecisions(questions);
  return (
    <div className="grid gap-4 tabular-nums">
      <p className="text-2xl font-semibold">{formatCost(total)}</p>
      <dl className="grid gap-2 text-sm">
        {[...Map.groupBy(jobs, (job) => job.jobKind)].map(([kind, items]) => (
          <CostRow key={kind} name={JOB_KIND_LABELS[kind].name} cost={totalOf(items, eurPerUsd)} />
        ))}
        <div className="border-t pt-2">
          <CostRow
            name={labelCostPerDecision(total, decisions)}
            cost={formatCostPerDecision(total, decisions)}
          />
        </div>
      </dl>
    </div>
  );
};
