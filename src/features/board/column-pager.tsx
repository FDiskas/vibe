import { useCallback, useRef, useState, type RefObject } from "react";
import { cn } from "cn";
import { IDEA_STATUS_LABELS, IDEA_STATUSES, type IdeaStatus } from "@/shared/statuses";
import { IDEA_STATUS_ICONS } from "./status-icons";

const reducesMotion = (): boolean => matchMedia("(prefers-reduced-motion: reduce)").matches;

interface ColumnPager {
  readonly scroller: RefObject<HTMLDivElement | null>;
  readonly current: IdeaStatus;
  readonly onScroll: () => void;
  readonly show: (status: IdeaStatus) => void;
}

/** On a phone one column fills the screen, so the scroll position tells which one shows. */
export const useColumnPager = (): ColumnPager => {
  const scroller = useRef<HTMLDivElement>(null);
  const [current, setCurrent] = useState<IdeaStatus>("idea");
  const onScroll = useCallback((): void => {
    const element = scroller.current;
    if (!element) return;
    const index = Math.round((element.scrollLeft / element.scrollWidth) * IDEA_STATUSES.length);
    setCurrent(IDEA_STATUSES[index] ?? "idea");
  }, []);
  const show = useCallback((status: IdeaStatus): void => {
    const element = scroller.current;
    const column = element?.children[IDEA_STATUSES.indexOf(status)];
    column?.scrollIntoView({
      behavior: reducesMotion() ? "instant" : "smooth",
      inline: "center",
      block: "nearest",
    });
  }, []);
  return { scroller, current, onScroll, show };
};

interface ColumnIndicatorProps extends Pick<ColumnPager, "current" | "show"> {
  readonly countOf: (status: IdeaStatus) => number;
}

/** Tells a phone which column shows, and opens another one with a press. */
export const ColumnIndicator = ({ current, show, countOf }: ColumnIndicatorProps) => (
  <nav aria-label="Lentos stulpeliai" className="grid grid-cols-4 border-b px-2 md:hidden">
    {IDEA_STATUSES.map((status) => {
      const Icon = IDEA_STATUS_ICONS[status];
      const isCurrent = status === current;
      return (
        <button
          key={status}
          type="button"
          aria-current={isCurrent ? "true" : undefined}
          onClick={() => show(status)}
          className={cn(
            "flex min-h-12 min-w-0 flex-col items-center justify-center gap-0.5 rounded-t-md border-b-2 border-transparent text-xs text-muted-foreground outline-none focus-visible:ring-[3px] focus-visible:ring-ring focus-visible:ring-inset",
            isCurrent && "border-primary font-semibold text-foreground",
          )}
        >
          <span className="flex items-center gap-1 tabular-nums">
            <Icon className="size-4" aria-hidden />
            {countOf(status)}
          </span>
          {IDEA_STATUS_LABELS[status]}
        </button>
      );
    })}
  </nav>
);
