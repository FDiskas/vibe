import type { JobLog } from "@/db/rows";
import { entriesOf, sumCosts } from "@/features/costs/ledger";
import { isJobUnfinished } from "@/features/jobs/job-view";
import { parseRoute, type Route } from "@/features/routing/route";
import type { Settings } from "@/features/settings/setting-store";

const monthOf = (iso: string): string => iso.slice(0, "2026-01".length);

const spentInMonth = ({ jobs, eurPerUsd, now }: Omit<PaidAutomation, "settings" | "route">) => {
  const month = monthOf(new Date(now).toISOString());
  const entries = jobs.flatMap((job) => entriesOf(job, eurPerUsd));
  return sumCosts(entries.filter(({ at }) => monthOf(at) === month)).known;
};

/** What the jobs that still run or wait can cost, so that several jobs cannot pass the cap together. */
const reservedCost = (jobs: ReadonlyArray<JobLog>): number =>
  jobs.filter(isJobUnfinished).reduce((total, job) => total + (parseRoute(job)?.estimate ?? 0), 0);

interface PaidAutomation {
  readonly settings: Pick<Settings, "paidAutomation" | "budget">;
  readonly route: Pick<Route, "estimate">;
  readonly jobs: ReadonlyArray<JobLog>;
  /** The budget is in euros, so the dollars of the jobs need the current rate. */
  readonly eurPerUsd: number;
  readonly now: number;
}

/** Why a paid job must not start by itself, or null when the user allowed it and the cap holds. */
export const paidAutomationBlocker = ({
  settings: { paidAutomation, budget },
  route: { estimate },
  jobs,
  eurPerUsd,
  now,
}: PaidAutomation): string | null => {
  if (!paidAutomation || budget <= 0) return "Mokami automatiniai darbai neleidžiami.";
  if (estimate === null) return "Modelio kaina nežinoma, todėl automatiškai jis nepaleidžiamas.";
  return spentInMonth({ jobs, eurPerUsd, now }) + reservedCost(jobs) + estimate > budget
    ? "Automatinis darbas viršytų mėnesio biudžetą."
    : null;
};
