import { ClockIcon, Loader2Icon } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import type { JobLog } from "@/db/rows";
import { findActiveJob, JOB_KIND_LABELS } from "@/features/jobs/job-view";
import { useNow } from "@/lib/use-now";

/** Shows that AI works on an idea. It has its own clock, so the board does not render each second. */
export const IdeaJobBadge = ({ jobs }: { readonly jobs: ReadonlyArray<JobLog> }) => {
  const now = useNow(jobs.length > 0);
  const activeJob = findActiveJob(jobs, now);
  if (!activeJob) return null;
  const isRunning = activeJob.state === "running";
  return (
    <Badge variant="secondary">
      {isRunning ? (
        <Loader2Icon className="text-primary motion-safe:animate-spin" aria-hidden />
      ) : (
        <ClockIcon aria-hidden />
      )}
      {isRunning ? JOB_KIND_LABELS[activeJob.kind].active : "Amber laukia eilėje"}
    </Badge>
  );
};
