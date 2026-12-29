import type { LucideIcon } from "lucide-react";
import { DropdownMenuItem } from "@/components/ui/dropdown-menu";
import type { JobLog } from "@/db/rows";
import type { IdeaId } from "@/db/schema";
import { useRequestJob } from "@/features/ai/use-request-job";
import { useJob } from "@/features/jobs/job-status";
import { JOB_BUSY } from "@/features/jobs/job-view";
import type { JobKind } from "@/shared/statuses";
import { describeRoute } from "./describe-route";
import type { TierChoice } from "./tier-menu";
import { useRouting } from "./use-routing";

interface JobMenuItemProps {
  readonly kind: JobKind;
  readonly icon: LucideIcon;
  readonly label: string;
  readonly ideaId: IdeaId;
  readonly targetId?: string | null;
  readonly jobs: ReadonlyArray<JobLog>;
  readonly tier: TierChoice;
  /** Why the job has nothing to work with, or null when it has. */
  readonly disabledReason?: string | null;
}

/** Starts one AI job from a menu. Like each button, it names the tier, the model and the price. */
export const JobMenuItem = ({
  kind,
  icon: Icon,
  label,
  ideaId,
  targetId = null,
  jobs,
  tier,
  disabledReason = null,
}: JobMenuItemProps) => {
  const request = useRequestJob();
  const { plan, blockerOf, isOffered } = useRouting(kind);
  const { isActive } = useJob(jobs, kind, targetId);
  if (!isOffered) return null;
  const override = tier === "auto" ? undefined : tier;
  const route = plan(override);
  const reason = isActive ? JOB_BUSY : (disabledReason ?? blockerOf(override));
  return (
    <DropdownMenuItem
      disabled={reason !== null}
      onSelect={() => void request({ kind, ideaId, targetId, route })}
    >
      <Icon />
      <span className="grid min-w-0">
        {label}
        <span className="text-xs text-muted-foreground tabular-nums [overflow-wrap:anywhere]">
          {reason ?? describeRoute(route)}
        </span>
      </span>
    </DropdownMenuItem>
  );
};
