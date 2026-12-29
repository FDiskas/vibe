import { Disclosure } from "@/components/disclosure";
import { useAllRows } from "@/db/queries";
import { JOB_KIND_LABELS } from "@/features/jobs/job-view";
import { SettingsBlock } from "@/features/settings/settings-block";
import { useSettings } from "@/features/settings/setting-store";
import { useNow } from "@/lib/use-now";
import { BudgetInput } from "./budget-input";
import { countDecisions, labelCostPerDecision } from "./cost-view";
import { estimateAccuracy } from "./estimate";
import {
  costOfJobs,
  entriesOf,
  euro,
  formatCost,
  formatCostPerDecision,
  sumCosts,
  type CostEntry,
} from "./ledger";

const MONTH_LENGTH = "2026-01".length;
const BUDGET_WARNING_SHARE = 0.8;

interface SplitProps {
  readonly name: string;
  readonly groups: ReadonlyMap<string, ReadonlyArray<CostEntry>>;
}

const Split = ({ name, groups }: SplitProps) => (
  <div>
    <h3 className="mb-1 text-xs text-muted-foreground">{name}</h3>
    <dl className="divide-y text-sm tabular-nums">
      {[...groups].map(([key, entries]) => (
        <div key={key} className="flex justify-between gap-2 py-1">
          <dt className="min-w-0 [overflow-wrap:anywhere]">{key}</dt>
          <dd className="text-right">{formatCost(sumCosts(entries))}</dd>
        </div>
      ))}
    </dl>
  </div>
);

const BudgetUse = ({ spent, budget }: { readonly spent: number; readonly budget: number }) => (
  <div className="grid gap-1 text-sm">
    <progress className="w-full accent-primary" max={budget} value={spent} />
    {euro(spent)} iš {euro(budget)}
    {spent >= BUDGET_WARNING_SHARE * budget && (
      <p role="alert" className="rounded-md bg-warning p-2 text-warning-foreground">
        Išnaudota {Math.round((100 * spent) / budget)} % mėnesio biudžeto.
      </p>
    )}
  </div>
);

export const SpendStats = () => {
  const jobs = useAllRows("jobLog");
  const decisions = countDecisions(useAllRows("question"));
  const { budget } = useSettings();
  const currentMonth = new Date(useNow(false)).toISOString().slice(0, MONTH_LENGTH);

  const total = costOfJobs(jobs);
  const entries = jobs.flatMap((job) =>
    entriesOf(job).map((entry) => ({ ...entry, kind: JOB_KIND_LABELS[job.jobKind].name })),
  );
  const months = Map.groupBy(entries, ({ at }) => at.slice(0, MONTH_LENGTH));
  const { mean, count } = estimateAccuracy(jobs);
  return (
    <SettingsBlock
      title="Visų idėjų DI išlaidos"
      info="Skaičiuojama iš darbų žurnalo. Nežinoma kaina yra darbo, kurio modelio nėra kainų lentelėje arba kurio tiekėjas neatsiuntė naudojimo duomenų."
    >
      <p className="text-2xl font-semibold tabular-nums">{formatCost(total)}</p>
      <p className="text-sm tabular-nums">
        {labelCostPerDecision(total, decisions)} · {formatCostPerDecision(total, decisions)}
      </p>
      <BudgetInput />
      {budget > 0 && (
        <BudgetUse spent={sumCosts(months.get(currentMonth) ?? []).known} budget={budget} />
      )}
      <p className="text-sm text-muted-foreground">
        Vidutinė absoliuti prognozės paklaida ·{" "}
        {mean === null ? "dar nėra duomenų" : `${euro(mean)} (${count})`}
      </p>
      {entries.length > 0 && (
        <Disclosure title="Išlaidos pagal darbą, tiekėją ir mėnesį">
          <div className="grid gap-4">
            <Split name="Pagal darbą" groups={Map.groupBy(entries, ({ kind }) => kind)} />
            <Split name="Pagal tiekėją" groups={Map.groupBy(entries, ({ provider }) => provider)} />
            <Split name="Pagal mėnesį (UTC)" groups={months} />
          </div>
        </Disclosure>
      )}
    </SettingsBlock>
  );
};
