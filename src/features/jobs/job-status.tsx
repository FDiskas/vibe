import { CircleAlertIcon, ClockIcon, Loader2Icon, RotateCcwIcon } from "lucide-react";
import type { ReactNode } from "react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import type { JobLog } from "@/db/rows";
import { useRequestJob } from "@/features/ai/use-request-job";
import { formatElapsed } from "@/lib/format";
import { useNow } from "@/lib/use-now";
import type { JobKind } from "@/shared/statuses";
import { ErrorDetails } from "./error-details";
import { explainJobError } from "./explain-error";
import { isJobActive, JOB_KIND_LABELS, latestJob, toJobView, type JobView } from "./job-view";

/** The newest job of one kind and target, with its live state. */
export const useJob = (
  jobs: ReadonlyArray<JobLog>,
  kind: JobKind,
  targetId: string | null = null,
): {
  readonly job: JobLog | null;
  readonly view: JobView | null;
  readonly isActive: boolean;
  readonly now: number;
} => {
  const job = latestJob(jobs, kind, targetId);
  const isUnfinished = job?.status === "queued" || job?.status === "running";
  const now = useNow(isUnfinished);
  const view = job && toJobView(job, now);
  return { job, view, isActive: view !== null && isJobActive(view), now };
};

const ActiveJob = ({ kind, view, now }: { kind: JobKind; view: JobView; now: number }) => {
  if (view.state !== "waiting" && view.state !== "running") return null;
  const isWaiting = view.state === "waiting";
  const parts = [
    JOB_KIND_LABELS[kind].active,
    ...(isWaiting ? [navigator.onLine ? "eilėje" : "laukia interneto"] : []),
    `praėjo ${formatElapsed(now - view.startedAt)}`,
    ...(view.state === "running" && view.isSlow ? ["užtrunka ilgiau nei įprasta"] : []),
  ];
  return (
    <p role="status" className="flex min-h-11 items-center gap-2 text-sm text-muted-foreground">
      {isWaiting ? (
        <ClockIcon className="size-4 shrink-0" />
      ) : (
        <Loader2Icon className="size-4 shrink-0 motion-safe:animate-spin" />
      )}
      <span className="tabular-nums">{parts.join(" · ")}</span>
    </p>
  );
};

const describeProblem = (job: JobLog, view: JobView): { title: string; text: string } => {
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
        text: "Puslapis buvo uždarytas darbui nesibaigus.",
      };
    default:
      return { title: `${name}: nepavyko`, text: explainJobError(job) };
  }
};

interface JobStatusProps {
  readonly jobs: ReadonlyArray<JobLog>;
  readonly kind: JobKind;
  readonly targetId?: string | null;
  /** More ways out of a problem, next to the retry button. */
  readonly children?: ReactNode;
}

/** Shows real progress of a job, or its problem with a retry button. Nothing restarts by itself. */
export const JobStatus = ({ jobs, kind, targetId = null, children }: JobStatusProps) => {
  const requestJob = useRequestJob();
  const { job, view, isActive, now } = useJob(jobs, kind, targetId);
  if (!job || !view || view.state === "done") return null;
  if (isActive) return <ActiveJob kind={kind} view={view} now={now} />;
  const { title, text } = describeProblem(job, view);
  const { ideaId } = job;
  return (
    <Alert role="alert">
      <CircleAlertIcon />
      <AlertTitle>{title}</AlertTitle>
      <AlertDescription>
        <p>{text}</p>
        <ErrorDetails job={job} />
        <div className="mt-1 flex flex-wrap gap-2">
          {ideaId && (
            <Button
              type="button"
              variant="outline"
              onClick={() => requestJob({ kind, ideaId, targetId })}
            >
              <RotateCcwIcon />
              Bandyti dar kartą
            </Button>
          )}
          {children}
        </div>
      </AlertDescription>
    </Alert>
  );
};
