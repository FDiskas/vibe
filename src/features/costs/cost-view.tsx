import type { JobLog, Question } from "@/db/rows";
import { JOB_KIND_LABELS } from "@/features/jobs/job-view";
import { tiers } from "@/features/routing/policy";
import { formatResponseTime } from "@/lib/format";
import { callsOf, tally, euro, totalOf } from "./ledger";

export function Reasons({ job }: { job: JobLog }) {
  const calls = callsOf(job);
  const reasons = [
    ...new Set(
      calls.flatMap(({ reason, tier }, i) => {
        if (!reason) return [];
        const label = calls[i - 1]?.tier === tier ? "Pakartota" : "Pakopa pakeista";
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
export function IdeaCosts({
  jobs,
  questions,
}: {
  jobs: readonly JobLog[];
  questions: readonly Question[];
}) {
  const count = questions.filter((q) => q.status === "resolved" && q.decisionMarkdown).length;
  const total = totalOf(jobs);
  const { amount, unknown } = tally(jobs);
  return (
    <details className="mx-4 border-b text-sm tabular-nums sm:mx-6">
      <summary className="cursor-pointer py-3 font-medium">DI išlaidos · {total}</summary>
      <dl className="grid gap-1 pb-4 text-xs">
        {[...Map.groupBy(jobs, (j) => j.jobKind)].map(([kind, items]) => (
          <div key={kind} className="flex justify-between gap-2">
            <dt>{JOB_KIND_LABELS[kind].name}</dt>
            <dd>{totalOf(items)}</dd>
          </div>
        ))}
        <div className="flex justify-between gap-2 border-t pt-2">
          <dt>Vienam priimtam sprendimui ({count})</dt>
          <dd>{count && !unknown ? euro(amount / count) : "–"}</dd>
        </div>
      </dl>
    </details>
  );
}
