import { SparklesIcon } from "lucide-react";
import { useId, useState } from "react";
import { InfoTip } from "@/components/info-tip";
import { Button } from "@/components/ui/button";
import type { IdeaId } from "@/db/schema";
import { useRequestJob } from "@/features/ai/use-request-job";
import type { JobKind } from "@/shared/statuses";
import { describeRoute } from "./describe-route";
import { DownloadModelButton } from "./download-model-button";
import { TIERS, tiers, type FollowUp, type Tier } from "./route";
import { useRouting } from "./use-routing";

interface GenerateProps {
  readonly kind: JobKind;
  readonly ideaId: IdeaId;
  readonly targetId?: string | null;
  readonly label: string;
  /** Why the job cannot start now, or null when it can. */
  readonly disabledReason: string | null;
  readonly primary?: boolean;
  /** What an earlier attempt did wrong. */
  readonly repair?: FollowUp | undefined;
}

/** A button that starts one AI job. Its label is binding: this tier, this model, this price. */
export const Generate = ({
  kind,
  ideaId,
  targetId = null,
  label,
  disabledReason,
  primary = false,
  repair,
}: GenerateProps) => {
  const [choice, setChoice] = useState<Tier | "auto">("auto");
  const reasonId = useId();
  const request = useRequestJob();
  const { plan, blockerOf, isOffered, localReason, explanation } = useRouting(kind);
  if (!isOffered) return null;

  const override = choice === "auto" ? undefined : choice;
  const route = plan(override);
  const blocker = blockerOf(override);
  const reason = disabledReason ?? blocker?.text ?? null;

  const run = async (): Promise<void> => {
    setChoice("auto");
    await request({ kind, ideaId, targetId, route: { ...route, ...(repair && { repair }) } });
  };
  return (
    <div className="grid max-w-full min-w-0 grid-cols-[minmax(0,auto)_auto_auto] items-center justify-start gap-1">
      <Button
        type="button"
        disabled={reason !== null}
        aria-describedby={reason === null ? undefined : reasonId}
        onClick={run}
        variant={primary ? "default" : "outline"}
        className="h-auto min-h-11 max-w-full min-w-0 shrink justify-start text-left whitespace-normal"
      >
        <SparklesIcon aria-hidden />
        <span className="min-w-0 [overflow-wrap:anywhere]">
          {label}
          <span className="block text-xs font-normal tabular-nums opacity-85">
            {override ? "" : "Auto: "}
            {describeRoute(route)}
          </span>
        </span>
      </Button>
      <select
        title={override ? tiers[override] : "Auto"}
        aria-label={`${label} · pakopa vienam kartui`}
        value={choice}
        onChange={(event) => setChoice(event.target.value as Tier | "auto")}
        className="h-11 w-20 rounded-md border bg-background px-2 text-sm text-foreground sm:w-32"
      >
        <option value="auto">Auto</option>
        {TIERS.map((tier) => {
          const tierReason = tier === "local" ? localReason : null;
          return (
            <option key={tier} value={tier} disabled={tierReason !== null}>
              {tiers[tier]}
              {tierReason && ` · ${tierReason}`}
            </option>
          );
        })}
      </select>
      <InfoTip text={explanation} />
      {reason !== null && (
        <small id={reasonId} className="col-span-3 text-muted-foreground">
          {reason}
        </small>
      )}
      {blocker?.needsDownload && (
        <div className="col-span-3">
          <DownloadModelButton />
        </div>
      )}
      {route.reasons.length > 0 && (
        <small className="col-span-3 text-muted-foreground">{route.reasons.join(" · ")}</small>
      )}
    </div>
  );
};
