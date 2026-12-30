import { Disclosure } from "@/components/disclosure";
import { CheckDetails } from "@/features/consistency/check-details";
import { CallCosts, Reasons } from "@/features/costs/cost-view";
import { callsOf, isFromCache, totalOf } from "@/features/costs/ledger";
import { useExchangeRate } from "@/features/costs/use-exchange-rate";
import { ScrollTextIcon } from "lucide-react";
import { EmptyState } from "@/components/empty-state";
import { Badge } from "@/components/ui/badge";
import type { JobLog } from "@/db/rows";
import { OriginalError } from "@/features/ai/ai-error-report";
import { formatDateTime, formatElapsed, formatNumber, formatResponseTime } from "@/lib/format";
import { useNow } from "@/lib/use-now";
import { isAutomatic } from "@/features/routing/route";
import { SUPERSEDED_NOTE } from "./job-note";
import { describeResult } from "./job-result";
import { StopJobButton } from "./job-status";
import {
  isJobActive,
  isJobProblem,
  isJobUnfinished,
  jobErrorOf,
  JOB_KIND_LABELS,
  toJobView,
  type JobView,
} from "./job-view";

const VISIBLE_JOBS = 50;
const NO_VALUE = "–";

const STATE_LABELS: Record<JobView["state"], string> = {
  waiting: "Eilėje",
  running: "Vykdoma",
  stuck: "Užstrigo",
  interrupted: "Nutraukta",
  cancelled: "Sustabdyta",
  failed: "Nepavyko",
  done: "Baigta",
};

const formatChars = (chars: number | null): string =>
  chars === null ? NO_VALUE : `${formatNumber(chars)} simb.`;

const describeResponseTime = (
  { responseMs, durationMs }: JobLog,
  view: JobView,
  now: number,
): string => {
  if (view.state === "running") return formatElapsed(now - view.startedAt);
  const measured = responseMs ?? durationMs;
  return measured === null ? NO_VALUE : formatResponseTime(measured);
};

const Metric = ({ label, value }: { readonly label: string; readonly value: string }) => (
  <div className="min-w-0">
    <dt className="text-xs text-muted-foreground">{label}</dt>
    <dd className="tabular-nums">{value}</dd>
  </div>
);

interface JobLogEntryProps {
  readonly job: JobLog;
  readonly now: number;
  readonly eurPerUsd: number;
}

const JobLogEntry = ({ job, now, eurPerUsd }: JobLogEntryProps) => {
  const view = toJobView(job, now);
  const error = jobErrorOf(job);
  const result = describeResult(job);
  return (
    <li className="grid gap-2 py-3 text-sm">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="font-medium">{JOB_KIND_LABELS[job.jobKind].name}</span>
        {isFromCache(job) && (
          <Badge variant="outline" className="ml-auto">
            Iš talpyklos
          </Badge>
        )}
        <Badge variant={isJobProblem(view) ? "destructive" : "secondary"}>
          {job.note === SUPERSEDED_NOTE ? "Pakeista naujesniu" : STATE_LABELS[view.state]}
        </Badge>
      </div>
      <p className="text-xs text-muted-foreground tabular-nums">
        {formatDateTime(job.queuedAt)} · bandymas {job.attempt}
        {isAutomatic(job) && " · automatinis"} · {totalOf([job], eurPerUsd)}
      </p>
      <dl className="grid grid-cols-3 gap-2">
        <Metric label="Įvestis" value={formatChars(job.contextChars)} />
        <Metric label="Išvestis" value={formatChars(job.outputChars)} />
        <Metric label="Atsako laikas" value={describeResponseTime(job, view, now)} />
      </dl>
      {result && <p>{result}</p>}
      <CheckDetails job={job} />
      <Reasons job={job} />
      {callsOf(job).length > 0 && (
        <Disclosure title="Modeliai, žetonai ir tarifai">
          <div className="grid gap-2">
            <CallCosts job={job} eurPerUsd={eurPerUsd} />
          </div>
        </Disclosure>
      )}
      {error && <OriginalError error={error} />}
      {isJobActive(view) && (
        <div className="-ml-3">
          <StopJobButton job={job} />
        </div>
      )}
    </li>
  );
};

export const JobLogList = ({ jobs }: { readonly jobs: ReadonlyArray<JobLog> }) => {
  const now = useNow(jobs.some(isJobUnfinished));
  const { eurPerUsd } = useExchangeRate();
  if (jobs.length === 0) return <EmptyState icon={ScrollTextIcon} title="DI darbų dar nebuvo" />;
  return (
    <ul className="divide-y">
      {jobs
        .toReversed()
        .slice(0, VISIBLE_JOBS)
        .map((job) => (
          <JobLogEntry key={job.id} job={job} now={now} eurPerUsd={eurPerUsd} />
        ))}
    </ul>
  );
};
