import { ShieldCheckIcon } from "lucide-react";
import { EmptyState } from "@/components/empty-state";
import type { Conflict, Idea, JobLog } from "@/db/rows";
import { JobStatus, useJob } from "@/features/jobs/job-status";
import { JOB_BUSY } from "@/features/jobs/job-view";
import { Generate } from "@/features/routing/generate";
import { ConflictCard } from "./conflict-card";
import { ConflictHistory } from "./conflict-history";
import { isSettled } from "./conflict-identity";
import { consistencyStateOf, type ConsistencyState } from "./consistency-freshness";
import { openConflicts } from "./open-conflicts";
import type { ConflictRows } from "./resolve-conflict";

const NO_CONFLICT_TITLES: Record<ConsistencyState, string> = {
  unchecked: "Prieštaravimai dar netikrinti. Patikrą paleidžiate patys",
  outdated: "Nuo paskutinės patikros idėja keitėsi. Patikrinkite iš naujo",
  fresh: "Atvirų prieštaravimų nėra",
};

export interface ConflictsSectionProps extends ConflictRows {
  readonly idea: Idea;
  readonly conflicts: ReadonlyArray<Conflict>;
  readonly jobs: ReadonlyArray<JobLog>;
}

export const ConflictsSection = ({
  idea,
  conflicts,
  questions,
  glossary,
  jobs,
}: ConflictsSectionProps) => {
  // Older checks were started by one question, but each check covers the whole idea.
  const checks = jobs
    .filter(({ jobKind }) => jobKind === "consistency")
    .map((job) => ({ ...job, targetId: null }));
  const check = useJob(checks, "consistency");
  const state = consistencyStateOf({ idea, questions, glossary }, jobs);
  const open = openConflicts(conflicts, questions);
  const rows = { questions, glossary };

  return (
    <div className="grid min-w-0 gap-3">
      <JobStatus jobs={checks} kind="consistency" />
      {open.length === 0 && !check.isVisible && (
        <EmptyState icon={ShieldCheckIcon} title={NO_CONFLICT_TITLES[state]} />
      )}
      {open.map((conflict) => (
        <ConflictCard key={conflict.id} conflict={conflict} rows={rows} />
      ))}
      <Generate
        kind="consistency"
        ideaId={idea.id}
        label="Tikrinti prieštaravimus"
        disabledReason={check.isActive ? JOB_BUSY : null}
      />
      <ConflictHistory conflicts={conflicts.filter(isSettled)} rows={rows} />
    </div>
  );
};
