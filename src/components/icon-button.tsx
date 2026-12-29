import type { ComponentProps, ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";

interface IconButtonProps extends Omit<ComponentProps<typeof Button>, "size" | "children"> {
  readonly label: string;
  readonly icon: ReactNode;
}

/** An icon without visible text, so its label shows as a tooltip and reaches screen readers. */
export const IconButton = ({ label, icon, variant = "ghost", ...props }: IconButtonProps) => (
  <Tooltip>
    <TooltipTrigger asChild>
      <Button type="button" variant={variant} size="icon" aria-label={label} {...props}>
        {icon}
      </Button>
    </TooltipTrigger>
    <TooltipContent>{label}</TooltipContent>
  </Tooltip>
);
