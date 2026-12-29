import { ChevronRightIcon, type LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";

/** The parts of an idea that stay closed until somebody needs them. */
export type FoldName =
  "analysis" | "discussion" | "implementation" | "verification" | "context" | "logs";

export const foldTriggerId = (name: FoldName): string => `fold-${name}`;

interface FoldSectionProps {
  readonly name: FoldName;
  readonly title: string;
  readonly icon: LucideIcon;
  /** What waits inside, for example a count. */
  readonly note?: string | null;
  readonly isOpen: boolean;
  readonly onOpenChange: (isOpen: boolean) => void;
  readonly children: ReactNode;
}

export const FoldSection = ({
  name,
  title,
  icon: Icon,
  note = null,
  isOpen,
  onOpenChange,
  children,
}: FoldSectionProps) => (
  <Collapsible open={isOpen} onOpenChange={onOpenChange} data-fold={name} className="min-w-0">
    <h3>
      <CollapsibleTrigger
        id={foldTriggerId(name)}
        className="group flex min-h-12 w-full items-center gap-2 rounded-md text-left text-sm font-medium outline-none hover:text-primary focus-visible:ring-[3px] focus-visible:ring-ring"
      >
        <ChevronRightIcon
          className="size-4 shrink-0 text-muted-foreground transition-transform group-data-[state=open]:rotate-90"
          aria-hidden
        />
        <Icon className="size-4 shrink-0 text-muted-foreground" aria-hidden />
        <span className="min-w-0 flex-1">{title}</span>
        {note && <span className="text-xs font-normal text-muted-foreground">{note}</span>}
      </CollapsibleTrigger>
    </h3>
    <CollapsibleContent className="grid min-w-0 gap-4 pt-1 pb-6">{children}</CollapsibleContent>
  </Collapsible>
);
