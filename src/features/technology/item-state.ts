import type { TechnologyItem } from "@/db/rows";
import { comparePositions } from "@/db/values";
import { TECHNOLOGY_AREAS } from "@/shared/statuses";

type Placed = Pick<TechnologyItem, "area" | "position">;

/** The stack comes first, because the other areas depend on it. */
export const sortByArea = <Item extends Placed>(items: ReadonlyArray<Item>): Item[] =>
  items.toSorted(
    (a, b) =>
      TECHNOLOGY_AREAS.indexOf(a.area) - TECHNOLOGY_AREAS.indexOf(b.area) || comparePositions(a, b),
  );

export const countPending = (items: ReadonlyArray<Pick<TechnologyItem, "status">>): number =>
  items.filter(({ status }) => status === "pending").length;
