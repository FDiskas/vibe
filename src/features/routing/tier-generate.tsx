import { SparklesIcon } from "lucide-react";
import { useId, useState } from "react";
import { Button } from "@/components/ui/button";
import type { IdeaId } from "@/db/schema";
import { useRequestJob } from "@/features/ai/use-request-job";
import type { JobKind } from "@/shared/statuses";
import { describeRoute } from "./describe-route";
import { MissingModelNote } from "./missing-model-note";
import type { FollowUp } from "./route";
import { TierMenu, type TierChoice } from "./tier-menu";
import { useRouting } from "./use-routing";

interface TierGenerateProps {
  readonly kind: JobKind;
  readonly ideaId: IdeaId;
  readonly targetId?: string | null;
  readonly label: string;
  /** Why the job cannot start now, or null when it can. */
  readonly disabledReason: string | null;
  readonly primary?: boolean;
  /** What an earlier attempt did wrong. */
  readonly repair?: FollowUp | undefined;
  readonly onStarted?: () => void;
}

/** The button of the advanced area. Its label is binding: this tier, this model, this price. */
export const TierGenerate = ({
  kind,
  ideaId,
  targetId = null,
  label,
  disabledReason,
  primary = false,
  repair,
  onStarted,
}: TierGenerateProps) => {
  const [choice, setChoice] = useState<TierChoice>("auto");
  const reasonId = useId();
  const routeId = useId();
  const request = useRequestJob();
  const routing = useRouting(kind);
  const { plan, blockerOf, missingModel, isOffered } = routing;
  if (!isOffered) return null;

  const override = choice === "auto" ? undefined : choice;
  const route = plan(override);
  const missing = missingModel(override);
  const reason = disabledReason ?? blockerOf(override);

  const run = async (): Promise<void> => {
    setChoice("auto");
    const isStarted = await request({
      kind,
      ideaId,
      targetId,
      route: { ...route, ...(repair && { repair }) },
    });
    if (isStarted) onStarted?.();
  };
  return (
    <div className="grid max-w-full min-w-0 justify-items-start gap-1">
      <div className="flex max-w-full min-w-0 items-stretch">
        <Button
          type="button"
          disabled={reason !== null}
          aria-describedby={reason === null ? routeId : `${routeId} ${reasonId}`}
          onClick={run}
          variant={primary ? "default" : "outline"}
          className="h-auto min-h-11 min-w-0 shrink justify-start rounded-r-none text-left whitespace-normal"
        >
          <SparklesIcon aria-hidden />
          <span className="min-w-0 [overflow-wrap:anywhere]">{label}</span>
        </Button>
        <TierMenu
          label={label}
          choice={choice}
          onChoose={setChoice}
          routing={routing}
          primary={primary}
        />
      </div>
      <small
        id={routeId}
        className="text-xs text-muted-foreground tabular-nums [overflow-wrap:anywhere]"
      >
        {override ? "" : "Auto: "}
        {describeRoute(route)}
      </small>
      {reason !== null && (
        <small id={reasonId} className="text-muted-foreground">
          {reason}
        </small>
      )}
      {missing && reason === null && <MissingModelNote model={missing} />}
      {route.reasons.length > 0 && (
        <small className="text-muted-foreground">{route.reasons.join(" · ")}</small>
      )}
    </div>
  );
};
