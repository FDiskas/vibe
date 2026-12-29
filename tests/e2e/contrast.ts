/** Finds text that is too weak against its real background, in the colors that the browser paints. */
import type { Page } from "playwright";

export const findWeakText = (page: Page): Promise<string[]> =>
  page.evaluate(() => {
    const NORMAL_RATIO = 4.5;
    const LARGE_RATIO = 3;
    const LARGE_PX = 24;
    const LARGE_BOLD_PX = 18.66;
    const BOLD = 700;
    type Color = readonly [number, number, number, number];
    const pen = new OffscreenCanvas(1, 1).getContext("2d", { willReadFrequently: true })!;

    const read = (css: string): Color => {
      pen.clearRect(0, 0, 1, 1);
      pen.fillStyle = css;
      pen.fillRect(0, 0, 1, 1);
      const [r, g, b, a] = pen.getImageData(0, 0, 1, 1).data;
      return [r!, g!, b!, a! / 255];
    };
    // oxlint-disable-next-line unicorn/consistent-function-scoping -- the page gets only this function
    const over = (top: Color, below: Color): Color => {
      const mix = (index: 0 | 1 | 2) => top[index] * top[3] + below[index] * (1 - top[3]);
      return [mix(0), mix(1), mix(2), 1];
    };
    const backgroundOf = (element: Element): Color => {
      const layers: Color[] = [];
      for (let box: Element | null = element; box; box = box.parentElement) {
        const color = read(getComputedStyle(box).backgroundColor);
        layers.push(color);
        if (color[3] === 1) break;
      }
      return layers.reduceRight<Color>((below, top) => over(top, below), [255, 255, 255, 1]);
    };
    // oxlint-disable-next-line unicorn/consistent-function-scoping -- the page gets only this function
    const luminance = ([r, g, b]: Color): number => {
      const [red, green, blue] = [r, g, b].map((value) => {
        const share = value / 255;
        return share <= 0.04045 ? share / 12.92 : ((share + 0.055) / 1.055) ** 2.4;
      });
      return 0.2126 * red! + 0.7152 * green! + 0.0722 * blue!;
    };
    const ratioOf = (first: Color, second: Color): number => {
      const [light, dark] = [luminance(first), luminance(second)].toSorted((a, b) => b - a);
      return (light! + 0.05) / (dark! + 0.05);
    };

    const scope = [...document.querySelectorAll("[role=dialog], [role=menu]")].at(-1);
    const walker = document.createTreeWalker(scope ?? document.body, NodeFilter.SHOW_TEXT);
    const weak = new Set<string>();
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      const element = node.parentElement!;
      const text = (node as Text).data.trim();
      if (!text || !element.checkVisibility({ visibilityProperty: true })) continue;
      if (element.closest(":disabled, [data-disabled], .sr-only, script, style")) continue;
      const { color, fontSize, fontWeight } = getComputedStyle(element);
      const size = Number.parseFloat(fontSize);
      const isLarge = size >= LARGE_PX || (size >= LARGE_BOLD_PX && Number(fontWeight) >= BOLD);
      const background = backgroundOf(element);
      const ratio = ratioOf(over(read(color), background), background);
      if (ratio < (isLarge ? LARGE_RATIO : NORMAL_RATIO))
        weak.add(`${ratio.toFixed(2)}: ${text.slice(0, 40)}`);
    }
    return [...weak];
  });
