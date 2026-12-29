import { ClockIcon, Loader2Icon } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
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
    <Tooltip>
      <TooltipTrigger asChild>
        <Badge variant="secondary" className="my-3 whitespace-normal">
          {isRunning ? (
            <Loader2Icon className="text-primary motion-safe:animate-spin" aria-hidden />
          ) : (
            <ClockIcon aria-hidden />
          )}
          {isRunning ? JOB_KIND_LABELS[activeJob.kind].active : "Amber laukia eilėje"}
        </Badge>
      </TooltipTrigger>
      <TooltipContent>Eigą ir atšaukimą rasite atvėrę idėją</TooltipContent>
    </Tooltip>
  );
};
