import type { JobLog, Question } from "@/db/rows";
import { JOB_KIND_LABELS } from "@/features/jobs/job-view";
import { parseRoute, tiers } from "@/features/routing/route";
import { formatResponseTime } from "@/lib/format";
import {
  callsOf,
  costOfJobs,
  euro,
  formatCost,
  formatCostPerDecision,
  totalOf,
  type CostSum,
} from "./ledger";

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
export function CallCosts({ job }: { job: JobLog }) {
  return (
    <>
      <Reasons job={job} />
      {callsOf(job).map(({ usage, model, provider, tier, cost, version, ms, at, hit }, i) => (
        <div
          key={at + i}
          className="grid min-w-0 gap-1 border-l-2 border-primary/50 pl-3 text-xs tabular-nums [overflow-wrap:anywhere]"
        >
          <strong>
            {tiers[tier]} · {provider} / {model} · {euro(cost)} · {formatResponseTime(ms)}
          </strong>
          {usage && (
            <span>
              Žetonai · įvestis {usage.input} · išvestis {usage.output} · talpykla {usage.cached} (
              {usage.input ? Math.round((100 * usage.cached) / usage.input) : 0} %)
              {usage.reasoning != null && " · mąstymas " + usage.reasoning}
            </span>
          )}
          <span className="text-muted-foreground">
            {hit ? "Atsakymas iš talpyklos" : "Tarifas · " + version}
          </span>
        </div>
      ))}
    </>
  );
}
const CostRow = ({ name, cost }: { readonly name: string; readonly cost: string }) => (
  <div className="flex justify-between gap-2">
    <dt className="min-w-0 [overflow-wrap:anywhere]">{name}</dt>
    <dd className="text-right">{cost}</dd>
  </div>
);

export const countDecisions = (questions: ReadonlyArray<Question>): number =>
  questions.filter((q) => q.status === "resolved" && q.decisionMarkdown).length;

export const labelCostPerDecision = ({ unknown }: CostSum, decisions: number): string =>
  `Vienam priimtam sprendimui${unknown > 0 && decisions > 0 ? " · dalinė suma" : ""}`;

interface IdeaCostsProps {
  readonly jobs: ReadonlyArray<JobLog>;
  readonly questions: ReadonlyArray<Question>;
}

export const IdeaCosts = ({ jobs, questions }: IdeaCostsProps) => {
  const total = costOfJobs(jobs);
  const decisions = countDecisions(questions);
  return (
    <details className="mx-4 border-b text-sm tabular-nums sm:mx-6">
      <summary className="cursor-pointer py-3 font-medium">
        DI išlaidos · {formatCost(total)}
      </summary>
      <dl className="grid gap-1 pb-4 text-xs">
        {[...Map.groupBy(jobs, (job) => job.jobKind)].map(([kind, items]) => (
          <CostRow key={kind} name={JOB_KIND_LABELS[kind].name} cost={totalOf(items)} />
        ))}
        <div className="border-t pt-2">
          <CostRow
            name={labelCostPerDecision(total, decisions)}
            cost={formatCostPerDecision(total, decisions)}
          />
        </div>
      </dl>
    </details>
  );
};
