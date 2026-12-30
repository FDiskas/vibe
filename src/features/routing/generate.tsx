import { KeyRoundIcon, SparklesIcon } from "lucide-react";
import { useId } from "react";
import { Link } from "@/app/link";
import { settingsPath } from "@/app/router";
import { Button } from "@/components/ui/button";
import type { IdeaId } from "@/db/schema";
import { useRequestJob } from "@/features/ai/use-request-job";
import { describeRoundedPrice } from "@/features/costs/rounded-price";
import type { JobKind } from "@/shared/statuses";
import { MissingModelNote } from "./missing-model-note";
import type { FollowUp } from "./route";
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
  readonly onStarted?: () => void;
}

/** Without a provider the work has no price and cannot start, so the button leads to the setup. */
const SetupLink = ({ isPrimary }: { readonly isPrimary: boolean }) => (
  <Button variant={isPrimary ? "default" : "outline"} asChild>
    <Link href={settingsPath("ai")}>
      <KeyRoundIcon aria-hidden />
      Prijungti DI
    </Link>
  </Button>
);

/** Starts one AI job. The price stands on the button, so nobody pays without seeing it. */
export const Generate = ({
  kind,
  ideaId,
  targetId = null,
  label,
  disabledReason,
  primary = false,
  repair,
  onStarted,
}: GenerateProps) => {
  const reasonId = useId();
  const request = useRequestJob();
  const { plan, blockerOf, missingModel, isOffered, hasApi } = useRouting(kind);
  if (!isOffered) return null;

  const route = plan();
  if (!hasApi && route.tier !== "local") return <SetupLink isPrimary={primary} />;
  const missing = missingModel();
  const reason = disabledReason ?? blockerOf();

  const run = async (): Promise<void> => {
    const isStarted = await request({
      kind,
      ideaId,
      targetId,
      route: { ...route, ...(repair && { repair }) },
    });
    if (isStarted) onStarted?.();
  };
  return (
    <div className="grid max-w-full min-w-0 gap-1">
      <Button
        type="button"
        disabled={reason !== null}
        aria-describedby={reason === null ? undefined : reasonId}
        onClick={run}
        variant={primary ? "default" : "outline"}
        className="h-auto min-h-11 max-w-full whitespace-normal"
      >
        <SparklesIcon aria-hidden />
        <span className="min-w-0 [overflow-wrap:anywhere]">
          {label}
          <span className="font-normal whitespace-nowrap tabular-nums">
            {" · "}
            {describeRoundedPrice(route.estimate)}
          </span>
        </span>
      </Button>
      {reason !== null && (
        <small id={reasonId} className="text-muted-foreground">
          {reason}
        </small>
      )}
      {missing && reason === null && <MissingModelNote model={missing} />}
    </div>
  );
};
