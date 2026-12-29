import { ArrowUpIcon, RotateCcwIcon } from "lucide-react";
import { ActionButton } from "@/components/action-button";
import type { JobLog } from "@/db/rows";
import type { IdeaId } from "@/db/schema";
import { useRequestJob } from "@/features/ai/use-request-job";
import { describePrice } from "@/features/costs/estimate";
import { JOB_KIND_LABELS } from "@/features/jobs/job-view";
import type { JobKind } from "@/shared/statuses";
import { confirmPaid } from "./confirm-paid";
import { DownloadModelButton } from "./download-model-button";
import { Generate } from "./generate";
import { tierAbove } from "./policy";
import { parseRoute, type Route } from "./route";
import { useRouting } from "./use-routing";

interface FollowUpActionsProps {
  readonly job: JobLog;
  readonly kind: JobKind;
  readonly ideaId: IdeaId;
}

const NO_BREAK_SPACE = "\u00a0";

const labelEscalation = ({ estimate }: Route): string =>
  estimate === 0
    ? "Eskaluoti į nemokamą API modelį (0 €)"
    : `Eskaluoti į mokamą API (${describePrice(estimate).replaceAll(" ", NO_BREAK_SPACE)})`;

/** What the user can do after a job did not finish. Nothing here starts without a click. */
export const FollowUpActions = ({ job, kind, ideaId }: FollowUpActionsProps) => {
  const request = useRequestJob();
  const { plan, blockerOf, hasApi, isOffered } = useRouting(kind);
  if (!isOffered) return null;

  const { targetId } = job;
  const failed = parseRoute(job);
  const repair = failed?.followUp;
  const start = (route: Route): Promise<void> =>
    request({ kind, ideaId, targetId, route: { ...route, ...(repair && { repair }) } });

  const nextTier =
    failed && job.status !== "cancelled" ? tierAbove(failed.tier, plan().tier) : null;
  const escalation = nextTier && plan(nextTier);
  const escalate = async (route: Route): Promise<void> => {
    if (await confirmPaid(JOB_KIND_LABELS[kind].name, route)) await start(route);
  };
  const localBlocker = blockerOf("local");
  return (
    <>
      {failed?.tier === "local" ? (
        <ActionButton
          type="button"
          variant="outline"
          disabledReason={localBlocker?.text ?? null}
          onClick={() => start(plan("local"))}
        >
          <RotateCcwIcon />
          Bandyti dar kartą lokaliai
        </ActionButton>
      ) : (
        <Generate
          kind={kind}
          ideaId={ideaId}
          targetId={targetId}
          label="Bandyti dar kartą"
          disabledReason={null}
          repair={repair}
        />
      )}
      {failed?.tier === "local" && localBlocker?.needsDownload && <DownloadModelButton />}
      {escalation && (
        <ActionButton
          type="button"
          variant="outline"
          className="h-auto min-h-11 max-w-full whitespace-normal"
          disabledReason={hasApi ? null : "Mokamam API pirma nustatykite DI tiekėją"}
          onClick={() => escalate(escalation)}
        >
          <ArrowUpIcon />
          {labelEscalation(escalation)}
        </ActionButton>
      )}
    </>
  );
};
