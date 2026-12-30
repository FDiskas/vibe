import type { JobLog } from "@/db/rows";
import { entriesOf, sumCosts } from "@/features/costs/ledger";
import { isJobUnfinished } from "@/features/jobs/job-view";
import { isPaidJob, parseRoute, type Route } from "@/features/routing/route";
import type { Settings } from "@/features/settings/setting-store";
import { automationPlanOf } from "./level";

const monthOf = (iso: string): string => iso.slice(0, "2026-01".length);

interface MonthInput {
  readonly jobs: ReadonlyArray<JobLog>;
  /** The budget is in euros, so the dollars of the jobs need the current rate. */
  readonly eurPerUsd: number;
  readonly now: number;
}

export const spentInMonth = ({ jobs, eurPerUsd, now }: MonthInput): number => {
  const month = monthOf(new Date(now).toISOString());
  const entries = jobs.flatMap((job) => entriesOf(job, eurPerUsd));
  return sumCosts(entries.filter(({ at }) => monthOf(at) === month)).known;
};

/** What the jobs that still run or wait can cost, so that several jobs cannot pass the cap together. */
const reservedCost = (jobs: ReadonlyArray<JobLog>): number =>
  jobs
    .filter((job) => isJobUnfinished(job) && isPaidJob(job))
    .reduce((total, job) => total + (parseRoute(job)?.estimate ?? 0), 0);

interface PaidAutomation extends MonthInput {
  readonly settings: Pick<Settings, "automationLevel" | "paidAutomation" | "budget">;
  readonly route: Pick<Route, "estimate">;
}

/** Why Amber does not start a job by itself. */
export type AutomationBlocker = "off" | "free-only" | "unknown-price" | "budget";

export const BLOCKER_TEXTS: Record<AutomationBlocker, string> = {
  off: "Automatika išjungta, todėl darbus paleidžiate patys.",
  "free-only": "Mokami darbai patys nepasileidžia, nes tam neskirtas biudžetas.",
  "unknown-price": "Modelio kaina nežinoma, todėl mokami darbai patys nepasileidžia.",
  budget: "Šio mėnesio DI biudžetas išnaudotas, todėl automatika sustojo.",
};

/** Null when the user allowed the job and the cap of the month still holds. */
export const paidAutomationBlocker = ({
  settings,
  route: { estimate },
  ...month
}: PaidAutomation): AutomationBlocker | null => {
  const { level, cap } = automationPlanOf(settings);
  if (level === "off") return "off";
  if (estimate === 0) return null;
  if (cap <= 0) return "free-only";
  if (estimate === null) return "unknown-price";
  return spentInMonth(month) + reservedCost(month.jobs) + estimate > cap ? "budget" : null;
};
