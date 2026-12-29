import { TriangleAlertIcon } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import type { Conflict } from "@/db/rows";

/** Opens the contradictions, so it receives the pressed element for the return of the focus. */
export type OpenConflicts = (opener: HTMLElement) => void;

interface ConflictMarkProps {
  readonly label: string;
  readonly onOpen: OpenConflicts;
}

export const ConflictMark = ({ label, onOpen }: ConflictMarkProps) => (
  <button
    type="button"
    onClick={(event) => onOpen(event.currentTarget)}
    className="group/mark inline-flex min-h-11 min-w-11 items-center justify-center rounded-md px-1 outline-none focus-visible:ring-[3px] focus-visible:ring-ring"
  >
    <Badge variant="warning" className="group-hover/mark:underline">
      <TriangleAlertIcon aria-hidden />
      {label}
    </Badge>
  </button>
);

/** True when one side of an open contradiction comes from this source. */
export const isInConflict = (
  conflicts: ReadonlyArray<Pick<Conflict, "sourceA" | "sourceB">>,
  source: string,
): boolean => conflicts.some(({ sourceA, sourceB }) => sourceA === source || sourceB === source);
