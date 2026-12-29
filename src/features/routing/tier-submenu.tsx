import { GaugeIcon } from "lucide-react";
import {
  DropdownMenuPortal,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
} from "@/components/ui/dropdown-menu";
import { TIERS, tiers } from "./route";
import type { TierChoice } from "./tier-menu";

const nameTier = (choice: TierChoice): string => (choice === "auto" ? "Auto" : tiers[choice]);

interface TierSubmenuProps {
  readonly choice: TierChoice;
  readonly onChoose: (choice: TierChoice) => void;
}

/** Picks the tier for the next action of the same menu. The menu stays open to show the prices. */
export const TierSubmenu = ({ choice, onChoose }: TierSubmenuProps) => (
  <DropdownMenuSub>
    <DropdownMenuSubTrigger>
      <GaugeIcon />
      Pakopa vienam kartui: {nameTier(choice)}
    </DropdownMenuSubTrigger>
    <DropdownMenuPortal>
      <DropdownMenuSubContent>
        <DropdownMenuRadioGroup
          value={choice}
          onValueChange={(value) => onChoose(value as TierChoice)}
        >
          {(["auto", ...TIERS] as const).map((value) => (
            <DropdownMenuRadioItem
              key={value}
              value={value}
              className="min-h-11"
              onSelect={(event) => event.preventDefault()}
            >
              {nameTier(value)}
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
      </DropdownMenuSubContent>
    </DropdownMenuPortal>
  </DropdownMenuSub>
);
