import { CircleCheckIcon, PauseCircleIcon } from "lucide-react";
import { useState } from "react";
import { navigate, settingsPath } from "@/app/router";
import { Button } from "@/components/ui/button";
import type { JobLog } from "@/db/rows";
import { nowIso } from "@/db/values";
import { BLOCKER_TEXTS } from "@/features/automation/paid-automation";
import { useAutomationPause } from "@/features/automation/use-automation-pause";
import { describeResult } from "@/features/jobs/job-result";
import { ActiveJob, JobStatus } from "@/features/jobs/job-status";
import { isJobActive, openIdeaJobs, toJobView } from "@/features/jobs/job-view";
import { internal } from "@/features/routing/policy";
import { isAutomatic } from "@/features/routing/route";
import { openPrices } from "@/features/settings/settings-link";
import { useNow } from "@/lib/use-now";
import type { JobKind } from "@/shared/statuses";
import { useWizard } from "./use-wizard";
import type { Stage } from "./wizard-step";

/** The step itself shows these jobs in full, so the line does not repeat them. */
const SHOWN_IN_STEP: Partial<Record<Stage, ReadonlyArray<JobLog["jobKind"]>>> = {
  questions: ["question-generation", "question-batch"],
  description: ["precise-description"],
  analysis: ["analysis", "technology"],
  export: ["export-regeneration"],
};

const isHousekeeping = ({ jobKind }: JobLog): boolean =>
  jobKind !== "replay" && internal(jobKind) && jobKind !== "title";

const latestAutomaticResult = (jobs: ReadonlyArray<JobLog>, openedAt: string): string | null => {
  const job = jobs
    .filter((each) => isAutomatic(each) && !isHousekeeping(each) && each.status === "done")
    .filter(({ finishedAt }) => (finishedAt ?? "") > openedAt)
    .toSorted((a, b) => (a.finishedAt ?? "").localeCompare(b.finishedAt ?? ""))
    .at(-1);
  return job ? describeResult(job) : null;
};

const FIXES = {
  budget: { label: "Keisti biudžetą", run: () => navigate(settingsPath("ai")) },
  "unknown-price": { label: "Įrašyti kainą", run: openPrices },
} as const;

const PauseLine = () => {
  const blocker = useAutomationPause();
  if (blocker === null) return null;
  const { label, run } = FIXES[blocker];
  return (
    <div className="flex flex-wrap items-center gap-x-2" data-automation-pause>
      <PauseCircleIcon className="size-4 shrink-0" aria-hidden />
      <span className="min-w-0 flex-1">{BLOCKER_TEXTS[blocker]}</span>
      <Button variant="link" className="px-0" onClick={run}>
        {label}
      </Button>
    </div>
  );
};

/** One quiet line about what Amber does by itself, with the button that stops it. */
export const AutomationLine = () => {
  const { rows, current } = useWizard();
  const { jobs } = rows;
  const [openedAt] = useState(nowIso);
  const now = useNow(true);
  const shown = SHOWN_IN_STEP[current.stage] ?? [];
  const open = openIdeaJobs(jobs, now).filter(
    (job) => !isHousekeeping(job) && !shown.includes(job.jobKind),
  );
  const active = open.find((job) => isJobActive(toJobView(job, now)));
  // Without a title from Amber the first words of the text stay, so its failure asks for nothing.
  const failed = open.find((job) => job.jobKind !== "title" && !isJobActive(toJobView(job, now)));
  const result = active || failed ? null : latestAutomaticResult(jobs, openedAt);
  return (
    <div className="shrink-0 px-4 text-sm text-muted-foreground empty:hidden sm:px-6">
      {active && <ActiveJob job={active} view={toJobView(active, now)} now={now} />}
      {!active && failed && (
        <div className="max-h-[35dvh] overflow-y-auto pb-2">
          <JobStatus jobs={jobs} kind={failed.jobKind as JobKind} />
        </div>
      )}
      {result && (
        <p role="status" className="flex min-h-8 items-center gap-2">
          <CircleCheckIcon className="size-4 shrink-0 text-primary" aria-hidden />
          {result}
        </p>
      )}
      <PauseLine />
    </div>
  );
};
