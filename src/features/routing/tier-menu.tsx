import { ChevronDownIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { describePrice } from "@/features/costs/estimate";
import { describeRoute, nameModel } from "./describe-route";
import { TIERS, tiers, type Tier } from "./route";
import type { useRouting } from "./use-routing";

export type TierChoice = Tier | "auto";

type Routing = Pick<ReturnType<typeof useRouting>, "plan" | "localReason" | "explanation">;

interface TierMenuProps {
  /** The name of the button that the choice belongs to. */
  readonly label: string;
  readonly choice: TierChoice;
  readonly onChoose: (choice: TierChoice) => void;
  readonly routing: Routing;
  readonly primary: boolean;
}

interface TierItemProps {
  readonly value: TierChoice;
  readonly name: string;
  readonly note: string;
  readonly disabled?: boolean;
}

const TierItem = ({ name, note, ...props }: TierItemProps) => (
  <DropdownMenuRadioItem className="min-h-11" {...props}>
    <span className="grid min-w-0">
      {name}
      <span className="text-xs text-muted-foreground tabular-nums [overflow-wrap:anywhere]">
        {note}
      </span>
    </span>
  </DropdownMenuRadioItem>
);

/** Its own component, so the prices are estimated only while the menu is open. */
const TierItems = ({ plan, localReason, explanation }: Routing) => (
  <>
    <TierItem value="auto" name="Auto" note={describeRoute(plan())} />
    {TIERS.map((tier) => {
      const route = plan(tier);
      const blocker = tier === "local" ? localReason : null;
      return (
        <TierItem
          key={tier}
          value={tier}
          name={tiers[tier]}
          note={blocker ?? `${nameModel(route)} · ${describePrice(route.estimate)}`}
          disabled={blocker !== null}
        />
      );
    })}
    <DropdownMenuSeparator />
    <p className="px-2 py-1.5 text-xs text-pretty text-muted-foreground">{explanation}</p>
  </>
);

/** The second half of a split button: picks another tier for one job, with its model and price. */
export const TierMenu = ({ label, choice, onChoose, routing, primary }: TierMenuProps) => (
  <DropdownMenu>
    <DropdownMenuTrigger asChild>
      <Button
        type="button"
        variant={primary ? "default" : "outline"}
        size="icon"
        aria-label={`${label} · pakopa vienam kartui`}
        className={
          primary
            ? "h-auto min-h-11 rounded-l-none border-l border-primary-foreground/30"
            : "h-auto min-h-11 rounded-l-none border-l-0 text-muted-foreground"
        }
      >
        <ChevronDownIcon />
      </Button>
    </DropdownMenuTrigger>
    <DropdownMenuContent align="end" className="w-72 max-w-[calc(100vw-1.5rem)]">
      <DropdownMenuLabel>Pakopa vienam kartui</DropdownMenuLabel>
      <DropdownMenuRadioGroup
        value={choice}
        onValueChange={(value) => onChoose(value as TierChoice)}
      >
        <TierItems {...routing} />
      </DropdownMenuRadioGroup>
    </DropdownMenuContent>
  </DropdownMenu>
);
