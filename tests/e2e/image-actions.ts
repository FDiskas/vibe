/** What a person does with images, and what the strip then shows. */
import type { Locator, Page } from "playwright";
import { findClippedText } from "./clipping";
import { createImage } from "./create-image";
import { check, DESKTOP, PHONE } from "./harness";
import type { Stack } from "./stack";

const PIXEL = 0.5;

export interface TestFile {
  readonly name: string;
  readonly mimeType: string;
  readonly buffer: Buffer;
}

export const stripIn = (area: Locator): Locator => area.locator("[data-image-strip]");
export const tilesIn = (area: Locator): Locator => stripIn(area).locator("> li");

export const pick = (area: Locator, files: ReadonlyArray<TestFile>): Promise<void> =>
  area
    .locator('input[type="file"]')
    .first()
    .setInputFiles([...files]);

/** Sends real clipboard or drag data with files to the editor. */
export const transfer = (
  editor: Locator,
  type: "paste" | "drop",
  files: ReadonlyArray<TestFile>,
  html = "",
): Promise<void> =>
  editor.evaluate(
    (element, { eventType, contents, markup }) => {
      const data = new DataTransfer();
      if (markup) data.setData("text/html", markup);
      for (const { name, mimeType, base64 } of contents)
        data.items.add(new File([Uint8Array.fromBase64(base64)], name, { type: mimeType }));
      const { left, top } = element.getBoundingClientRect();
      const options = { bubbles: true, cancelable: true };
      element.dispatchEvent(
        eventType === "paste"
          ? new ClipboardEvent("paste", { ...options, clipboardData: data })
          : new DragEvent("drop", {
              ...options,
              dataTransfer: data,
              clientX: left + 20,
              clientY: top + 15,
            }),
      );
    },
    {
      eventType: type,
      markup: html,
      contents: files.map(({ name, mimeType, buffer }) => ({
        name,
        mimeType,
        base64: buffer.toString("base64"),
      })),
    },
  );

/** Waits until each picture is really drawn, not only present. */
export const waitForPreviews = async (area: Locator, count: number): Promise<void> => {
  await tilesIn(area)
    .nth(count - 1)
    .locator("img")
    .waitFor();
  await tilesIn(area)
    .locator("img")
    .evaluateAll((images) =>
      Promise.all(images.map((image) => (image as HTMLImageElement).decode())),
    );
};

export const namesIn = (area: Locator): Promise<string[]> =>
  tilesIn(area).locator("p[title]").allInnerTexts();

export const focusedLabel = (page: Page): Promise<string | null> =>
  page.evaluate(() => document.activeElement?.getAttribute("aria-label") ?? null);

/** Positions in pixels, to prove that the strip is straight. */
export const measureStrip = (area: Locator) =>
  stripIn(area).evaluate((strip) => {
    const boxes = [...strip.children].map((tile) => {
      const picture = tile.firstElementChild!.getBoundingClientRect();
      return { left: picture.left, top: picture.top, width: picture.width, height: picture.height };
    });
    const editor = strip.parentElement!.querySelector(".tiptap, textarea")?.closest(".rounded-md");
    return {
      boxes,
      stripLeft: strip.getBoundingClientRect().left,
      stripRight: strip.getBoundingClientRect().right,
      stripTop: strip.getBoundingClientRect().top,
      editorLeft: editor?.getBoundingClientRect().left ?? null,
      editorBottom: editor?.getBoundingClientRect().bottom ?? null,
    };
  });

export const pngOf = async (
  stack: Stack,
  name: string,
  width: number,
  height = 600,
): Promise<TestFile> => ({
  name,
  mimeType: "image/png",
  buffer: await createImage(stack.browser, width, height),
});
export const CORRUPT: TestFile = {
  name: "sugadintas.png",
  mimeType: "image/png",
  buffer: Buffer.from("not a picture"),
};
export const DOCUMENT: TestFile = {
  name: "sutartis.pdf",
  mimeType: "application/pdf",
  buffer: Buffer.from("%PDF-1.4"),
};

export const removeButton = (area: Locator, name: string): Locator =>
  area.getByRole("button", { name: `Pašalinti „${name}“`, exact: true });
export const undoLast = (page: Page): Promise<void> =>
  page.locator("[data-sonner-toast]").getByRole("button", { name: "Atšaukti" }).last().click();
export const checkNames = async (label: string, area: Locator, expected: ReadonlyArray<string>) => {
  const names = await namesIn(area);
  check(label, names.join("|") === expected.join("|"), names.join(", "));
};

export const checkGeometry = async (page: Page, area: Locator, view: string): Promise<void> => {
  for (const viewport of [DESKTOP, PHONE]) {
    await page.setViewportSize(viewport);
    await page.waitForTimeout(500);
    const { boxes, ...strip } = await measureStrip(area);
    const label = `${view} ${viewport.width}px`;
    const sizes = new Set(boxes.map(({ width, height }) => `${width}x${height}`));
    check(`${label}: one thumbnail size`, sizes.size === 1, [...sizes].join(", "));
    const offset = Math.abs(boxes[0]!.left - strip.stripLeft);
    const editorOffset = Math.abs(strip.stripLeft - (strip.editorLeft ?? Number.NaN));
    check(
      `${label}: thumbnails line up with the editor`,
      offset <= PIXEL && editorOffset <= PIXEL,
      `${offset}px and ${editorOffset}px off, ${strip.stripTop - (strip.editorBottom ?? 0)}px under it`,
    );
    const rows = Map.groupBy(boxes, ({ top }) => Math.round(top));
    check(
      `${label}: whole rows inside the strip`,
      boxes.every(({ left, width }) => left + width <= strip.stripRight + PIXEL),
      [...rows].map(([top, row]) => `${row.length} at ${top}`).join(", "),
    );
    const clipped = await findClippedText(page);
    check(`${label}: no clipped text`, clipped.length === 0, clipped.join("; "));
  }
  await page.setViewportSize(DESKTOP);
};

/** Waits for the note about this file, because an older note can still be on the screen. */
export const waitForDuplicateNote = async (page: Page, name: string): Promise<void> => {
  const notice = page.locator("[data-sonner-toast]").filter({ hasText: `„${name}“` });
  await notice.getByText("Šis vaizdas jau pridėtas").waitFor();
};
