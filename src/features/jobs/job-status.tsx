import { Reasons } from "@/features/costs/cost-view";
import { isFromCache } from "@/features/costs/ledger";
import {
  CircleAlertIcon,
  CircleCheckIcon,
  ClockIcon,
  Loader2Icon,
  CircleStopIcon,
  HistoryIcon,
  SettingsIcon,
  XIcon,
} from "lucide-react";
import { navigate, settingsPath } from "@/app/router";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { useEvolu } from "@/db/evolu";
import type { JobLog } from "@/db/rows";
import { AiErrorReport } from "@/features/ai/ai-error-report";
import { adviseOnAiError } from "@/features/ai/explain-ai-error";
import { FollowUpActions } from "@/features/routing/follow-up-actions";
import { isAutomatic, parseRoute } from "@/features/routing/route";
import { formatElapsed } from "@/lib/format";
import { useNow } from "@/lib/use-now";
import type { JobKind } from "@/shared/statuses";
import { DISMISSED_NOTE, waitLabelOf } from "./job-note";
import { describeResult } from "./job-result";
import { cancelJobs } from "./job-runner";
import {
  isJobActive,
  isJobSettled,
  isJobUnfinished,
  jobErrorOf,
  JOB_KIND_LABELS,
  latestJob,
  toJobView,
  type JobView,
} from "./job-view";

/** The newest job of one kind and target, with its live state. */
export const useJob = (
  jobs: ReadonlyArray<JobLog>,
  kind: JobKind,
  targetId: string | null = null,
): {
  readonly job: JobLog | null;
  readonly view: JobView | null;
  readonly isActive: boolean;
  /** True while JobStatus shows progress or a problem, so an empty state must not. */
  readonly isVisible: boolean;
  readonly now: number;
} => {
  const job = latestJob(jobs, kind, targetId);
  const now = useNow(job !== null && isJobUnfinished(job));
  const view = job && !isJobSettled(job) ? toJobView(job, now) : null;
  return {
    job,
    view,
    isActive: view !== null && isJobActive(view),
    isVisible: view !== null && view.state !== "done",
    now,
  };
};

/** Stops one job. Its answer is dropped, and the user can start it again. */
export const StopJobButton = ({ job }: { readonly job: JobLog }) => {
  const db = useEvolu();
  return (
    <Button type="button" variant="ghost" onClick={() => cancelJobs(db, [job])}>
      <CircleStopIcon />
      Sustabdyti
    </Button>
  );
};

const describeWait = (job: JobLog): string => {
  const isOffline = !navigator.onLine && parseRoute(job)?.tier !== "local";
  return waitLabelOf(job.note) ?? (isOffline ? "laukia interneto" : "eilėje");
};

export const ActiveJob = ({ job, view, now }: { job: JobLog; view: JobView; now: number }) => {
  if (view.state !== "waiting" && view.state !== "running") return null;
  const isWaiting = view.state === "waiting";
  const parts = [
    JOB_KIND_LABELS[job.jobKind].active,
    ...(isAutomatic(job) ? ["automatiškai"] : []),
    ...(isWaiting ? [describeWait(job)] : []),
    `praėjo ${formatElapsed(now - view.startedAt)}`,
    ...(view.state === "running" && view.isSlow ? ["užtrunka ilgiau nei įprasta"] : []),
  ];
  return (
    <div className="flex flex-wrap items-center gap-x-2">
      <p role="status" className="flex min-h-11 items-center gap-2 text-sm text-muted-foreground">
        {isWaiting ? (
          <ClockIcon className="size-4 shrink-0" />
        ) : (
          <Loader2Icon className="size-4 shrink-0 motion-safe:animate-spin" />
        )}
        <span className="tabular-nums">{parts.join(" · ")}</span>
      </p>
      <StopJobButton job={job} />
    </div>
  );
};

const describeProblem = (job: JobLog, view: JobView): { title: string; text: string | null } => {
  const { name } = JOB_KIND_LABELS[job.jobKind];
  switch (view.state) {
    case "stuck":
      return {
        title: `${name}: užstrigo`,
        text: `Praėjo ${formatElapsed(view.elapsedMs)}, o atsakymo nėra.`,
      };
    case "interrupted":
      return {
        title: `${name}: nutraukta`,
        text: "Naršyklė sustabdė darbą, kai programėlė buvo uždaryta.",
      };
    case "cancelled":
      return { title: `${name}: sustabdyta`, text: "Darbas sustabdytas, todėl atsakymo nėra." };
    default:
      return { title: `${name}: nepavyko`, text: null };
  }
};

const FinishedJob = ({ job }: { readonly job: JobLog }) => {
  const result = describeResult(job);
  return (
    <>
      <Reasons job={job} />
      {result && (
        <p role="status" className="flex items-center gap-2 text-sm text-muted-foreground">
          <CircleCheckIcon className="size-4 shrink-0 text-primary" />
          {result}
        </p>
      )}
      {isFromCache(job) && (
        <p role="status" className="flex items-center gap-2 text-sm text-muted-foreground">
          <HistoryIcon className="size-4 shrink-0" />
          Įvestis nepasikeitė, todėl rodomas ankstesnis rezultatas. Modelis nekviestas.
        </p>
      )}
    </>
  );
};

/** The user did not start an automatic job, so its problem can be closed without a retry. */
const DismissButton = ({ job }: { readonly job: JobLog }) => {
  const db = useEvolu();
  return (
    <Button
      type="button"
      variant="ghost"
      onClick={() => db.update("jobLog", { id: job.id, note: DISMISSED_NOTE })}
    >
      <XIcon />
      Uždaryti
    </Button>
  );
};

interface JobStatusProps {
  readonly jobs: ReadonlyArray<JobLog>;
  readonly kind: JobKind;
  readonly targetId?: string | null;
}

/** Shows real progress of a job, or its problem with a retry button. A stopped job never restarts by itself. */
export const JobStatus = ({ jobs, kind, targetId = null }: JobStatusProps) => {
  const { job, view, isActive, now } = useJob(jobs, kind, targetId);
  if (!job || !view) return null;
  if (view.state === "done") return <FinishedJob job={job} />;
  if (isActive) return <ActiveJob job={job} view={view} now={now} />;
  const { title, text } = describeProblem(job, view);
  const { ideaId } = job;
  const error = view.state === "failed" ? jobErrorOf(job) : null;
  return (
    <Alert role="alert">
      <CircleAlertIcon />
      <AlertTitle>{title}</AlertTitle>
      <AlertDescription>
        {text && <p>{text}</p>}
        {error && <AiErrorReport error={error} />}
        <div className="mt-1 flex flex-wrap items-center gap-2">
          {ideaId && <FollowUpActions job={job} kind={kind} ideaId={ideaId} />}
          {error && adviseOnAiError(error).isFixedInSettings && (
            <Button type="button" variant="ghost" onClick={() => navigate(settingsPath("ai"))}>
              <SettingsIcon />
              Atverti DI nustatymus
            </Button>
          )}
          {isAutomatic(job) && <DismissButton job={job} />}
        </div>
      </AlertDescription>
    </Alert>
  );
};
