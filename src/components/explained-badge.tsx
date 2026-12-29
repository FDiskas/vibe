import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import { Badge } from "@/components/ui/badge";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";

interface ExplainedBadgeProps {
  readonly icon: LucideIcon;
  readonly label: string;
  readonly variant?: "secondary" | "warning" | "ghost";
  /** What the badge means, or the details behind it. */
  readonly children: ReactNode;
}

/** A badge that opens its explanation, so nobody has to guess its meaning. */
export const ExplainedBadge = ({
  icon: Icon,
  label,
  variant = "secondary",
  children,
}: ExplainedBadgeProps) => (
  <Popover>
    <PopoverTrigger
      type="button"
      className="group/badge inline-flex min-h-11 min-w-11 items-center justify-center rounded-md outline-none focus-visible:ring-[3px] focus-visible:ring-ring"
    >
      <Badge variant={variant} className="whitespace-normal group-hover/badge:underline">
        <Icon aria-hidden />
        {label}
      </Badge>
    </PopoverTrigger>
    <PopoverContent align="start" className="grid gap-2 text-sm text-pretty">
      {children}
    </PopoverContent>
  </Popover>
);
