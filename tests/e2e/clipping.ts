/** Finds text that does not fit: letters that a box cuts off, also when only the ink of a letter leaves its own box. */
import type { Page } from "playwright";

export const findClippedText = (page: Page): Promise<string[]> =>
  page.evaluate(() => {
    const TOLERANCE_PX = 0.5;
    const MAX_CHARS = 400;
    const pen = document.createElement("canvas").getContext("2d")!;

    /** The first letter of each line, with the place where its ink starts. */
    // oxlint-disable-next-line unicorn/consistent-function-scoping -- the page gets only this function
    const linesOf = (node: Text) => {
      const style = getComputedStyle(node.parentElement!);
      pen.font = `${style.fontStyle} ${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
      const text = node.data.slice(0, MAX_CHARS);
      const lines: Array<{ left: number; right: number; bottom: number; text: string }> = [];
      const range = document.createRange();
      for (let index = 0; index < text.length; index += 1) {
        if (!text[index]!.trim()) continue;
        range.setStart(node, index);
        range.setEnd(node, index + 1);
        const box = range.getBoundingClientRect();
        if (box.width === 0) continue;
        const line = lines.at(-1);
        if (line && Math.abs(line.bottom - box.bottom) < 2) {
          line.right = Math.max(line.right, box.right);
          continue;
        }
        const left = box.left - Math.max(0, pen.measureText(text[index]!).actualBoundingBoxLeft);
        lines.push({
          left,
          right: box.right,
          bottom: box.bottom,
          text: text.slice(index, index + 24),
        });
      }
      return lines;
    };

    const found = new Set<string>();
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      const parent = node.parentElement!;
      if (!(node as Text).data.trim() || !parent.checkVisibility({ visibilityProperty: true }))
        continue;
      if (parent.closest("[data-sonner-toaster], .sr-only, script, style, option")) continue;
      const lines = linesOf(node as Text);
      let hasEllipsis = false;
      for (let box: Element | null = parent; box; box = box.parentElement) {
        const { overflowX, textOverflow } = getComputedStyle(box);
        // An ellipsis at the end is meant. The start of the text must still be whole.
        hasEllipsis ||= textOverflow === "ellipsis";
        if (overflowX === "visible") continue;
        const left = box.getBoundingClientRect().left + box.clientLeft;
        const right = left + box.clientWidth;
        const canScroll = overflowX !== "hidden" && overflowX !== "clip";
        for (const line of lines) {
          if (line.left < left - TOLERANCE_PX - (canScroll ? box.scrollLeft : 0))
            found.add(`left ${(left - line.left).toFixed(1)}px: ${line.text}`);
          if (!canScroll && !hasEllipsis && line.right > right + TOLERANCE_PX)
            found.add(`right ${(line.right - right).toFixed(1)}px: ${line.text}`);
        }
        if (canScroll) break;
      }
    }
    return [...found];
  });

export const findSidewaysScroll = (page: Page): Promise<string[]> =>
  page.evaluate(() =>
    [...document.querySelectorAll<HTMLElement>("html, body, main, [role=dialog], [role=dialog] *")]
      .filter((element) => {
        const { overflowX } = getComputedStyle(element);
        const canScroll = overflowX === "auto" || overflowX === "scroll";
        const isPage = element === document.documentElement;
        return (canScroll || isPage) && element.scrollWidth > element.clientWidth + 1;
      })
      // A phone moves between the columns of the board with a swipe.
      .filter((element) => !element.closest("pre, .markdown, .tiptap, [data-column-pager]"))
      .map((element) => `${element.tagName}.${element.className.toString().slice(0, 40)}`),
  );
