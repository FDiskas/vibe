import { CheckIcon, HandIcon, Loader2Icon } from "lucide-react";
import { cn } from "cn";
import { Badge } from "@/components/ui/badge";
import type { CardSummary } from "./card-summary";

const TURN_ICONS = { user: HandIcon, amber: Loader2Icon, nobody: CheckIcon } as const;

/** What happens next and whose turn it is. The words tell it too, not only the color. */
export const NextStepMark = ({ next: { label, turn } }: Pick<CardSummary, "next">) => {
  const Icon = TURN_ICONS[turn];
  return (
    <p
      data-next-step={turn}
      className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 pt-2 text-sm font-medium"
    >
      <Icon
        aria-hidden
        className={cn(
          "size-4 shrink-0",
          turn === "nobody" ? "text-muted-foreground" : "text-primary",
          turn === "amber" && "motion-safe:animate-spin",
        )}
      />
      <span className="min-w-0 flex-1 [overflow-wrap:anywhere]">{label}</span>
      {turn === "user" && <Badge>Laukia jūsų</Badge>}
      {turn === "amber" && <Badge variant="secondary">Dirba Amber</Badge>}
    </p>
  );
};

export const CardProgress = ({ stage, marks }: Pick<CardSummary, "stage" | "marks">) => (
  <div className="grid gap-1 pt-2">
    <div aria-hidden className="flex gap-0.5">
      {marks.map(({ stage: each, state }) => (
        <span
          key={each}
          className={cn(
            "h-1 flex-1 rounded-full",
            state === "ahead" ? "bg-muted-foreground/25" : "bg-primary",
          )}
        />
      ))}
    </div>
    <p className="text-xs text-muted-foreground tabular-nums">{stage}</p>
  </div>
);
