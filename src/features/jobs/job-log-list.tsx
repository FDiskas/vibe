import { ScrollTextIcon } from "lucide-react";
import { EmptyState } from "@/components/empty-state";
import { Badge } from "@/components/ui/badge";
import type { JobLog } from "@/db/rows";
import { formatDateTime, formatElapsed, formatNumber } from "@/lib/format";
import { useNow } from "@/lib/use-now";
import { ErrorDetails } from "./error-details";
import { JOB_KIND_LABELS, toJobView, type JobView } from "./job-view";

const VISIBLE_JOBS = 50;

const STATE_LABELS: Record<JobView["state"], string> = {
  waiting: "Eilėje",
  running: "Vykdoma",
  stuck: "Užstrigo",
  interrupted: "Nutraukta",
  failed: "Nepavyko",
  done: "Baigta",
};
const PROBLEM_STATES = new Set<JobView["state"]>(["stuck", "interrupted", "failed"]);

const describeJob = ({ queuedAt, durationMs, attempt, contextChars }: JobLog): string =>
  [
    formatDateTime(queuedAt),
    ...(durationMs === null ? [] : [`truko ${formatElapsed(durationMs)}`]),
    `bandymas ${attempt}`,
    ...(contextChars === null ? [] : [`${formatNumber(contextChars)} simb.`]),
  ].join(" · ");

export const JobLogList = ({ jobs }: { readonly jobs: ReadonlyArray<JobLog> }) => {
  const now = useNow(jobs.some(({ status }) => status === "queued" || status === "running"));
  if (jobs.length === 0) return <EmptyState icon={ScrollTextIcon} title="DI darbų dar nebuvo" />;
  return (
    <ul className="divide-y">
      {jobs
        .toReversed()
        .slice(0, VISIBLE_JOBS)
        .map((job) => {
          const { state } = toJobView(job, now);
          return (
            <li key={job.id} className="grid gap-1 py-3 text-sm">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-medium">{JOB_KIND_LABELS[job.jobKind].name}</span>
                <Badge variant={PROBLEM_STATES.has(state) ? "destructive" : "secondary"}>
                  {STATE_LABELS[state]}
                </Badge>
              </div>
              <p className="text-xs text-muted-foreground tabular-nums">{describeJob(job)}</p>
              <ErrorDetails job={job} />
            </li>
          );
        })}
    </ul>
  );
};
