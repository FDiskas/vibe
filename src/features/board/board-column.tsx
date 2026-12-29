import { useDroppable } from "@dnd-kit/core";
import type { ReactNode } from "react";
import { cn } from "cn";
import { ScrollArea } from "@/components/ui/scroll-area";
import { IDEA_STATUS_LABELS, type IdeaStatus } from "@/shared/statuses";
import { IDEA_STATUS_ICONS } from "./status-icons";

interface BoardColumnProps {
  readonly status: IdeaStatus;
  readonly count: number;
  /** A control at the end of the header. */
  readonly action?: ReactNode;
  readonly children: ReactNode;
}

export const BoardColumn = ({ status, count, action, children }: BoardColumnProps) => {
  const { setNodeRef, isOver } = useDroppable({
    id: `column:${status}`,
    data: { status, beforeId: null },
  });
  const Icon = IDEA_STATUS_ICONS[status];
  return (
    <section
      ref={setNodeRef}
      aria-labelledby={`column-${status}`}
      className={cn(
        "flex w-72 shrink-0 snap-start flex-col rounded-xl bg-muted/50 transition-colors",
        isOver && "bg-primary/10",
      )}
    >
      <header className="flex min-h-12 items-center gap-2 px-3">
        <Icon className="size-4 text-muted-foreground" aria-hidden />
        <h2 id={`column-${status}`} className="text-sm font-semibold">
          {IDEA_STATUS_LABELS[status]}
        </h2>
        <span className="text-sm text-muted-foreground tabular-nums">
          <span className="sr-only">Idėjų: </span>
          {count}
        </span>
        {action && <div className="ml-auto">{action}</div>}
      </header>
      <ScrollArea className="min-h-0 flex-1 [&>[data-slot=scroll-area-viewport]>div]:!block">
        {count === 0 && (
          <p className="px-3 pt-1 pb-3 text-sm text-muted-foreground">Idėjų čia nėra</p>
        )}
        <ul className="grid gap-2 p-2 pt-0">{children}</ul>
      </ScrollArea>
    </section>
  );
};
