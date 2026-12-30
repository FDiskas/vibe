import { type RefObject, useRef, useState } from "react";

const OUTLINE_MS = 1800;
const OUTLINE = { outline: "3px solid var(--ring)", outlineOffset: "2px" };
/** A change taller than this share of the screen shows its start, not its middle. */
const TALL_SHARE = 0.5;

const reveal = (element: Element): void => {
  const isTall = element.getBoundingClientRect().height > window.innerHeight * TALL_SHARE;
  element.scrollIntoView({ block: isTall ? "start" : "center" });
  element.animate(
    [OUTLINE, { ...OUTLINE, offset: 0.8 }, { ...OUTLINE, outlineColor: "transparent" }],
    OUTLINE_MS,
  );
};

export interface ChangeNavigation {
  readonly listRef: RefObject<HTMLDivElement | null>;
  /** Null until the user goes to the first change. */
  readonly position: number | null;
  readonly goNext: () => void;
  readonly goPrevious: () => void;
}

/** Visits the changes in page order. After the last one comes the first one again. */
export const useChangeNavigation = (): ChangeNavigation => {
  const listRef = useRef<HTMLDivElement>(null);
  const [position, setPosition] = useState<number | null>(null);
  const goTo = (pick: (count: number) => number): void => {
    const changes = listRef.current?.querySelectorAll("[data-change]") ?? [];
    if (changes.length === 0) return;
    const index = (pick(changes.length) + changes.length) % changes.length;
    reveal(changes[index]!);
    setPosition(index);
  };
  return {
    listRef,
    position,
    goNext: () => goTo(() => (position ?? -1) + 1),
    goPrevious: () => goTo((count) => (position ?? count) - 1),
  };
};
