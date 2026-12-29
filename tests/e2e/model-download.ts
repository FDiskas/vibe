/** Proves that a model download shows in one place, and that it never moves the page. */
import type { Page } from "playwright";
import { embeddingModel } from "@/features/local/curated-models";
import { modelCache } from "@/features/local/local-model";
import {
  JOB,
  TITLE,
  VIEWPORTS,
  advance,
  agreeToDownload,
  announced,
  cancelButton,
  card,
  checkText,
  chip,
  closeIdea,
  focusedLabel,
  goToBoard,
  openApp,
  openIdea,
  openModels,
  pickLargeModel,
  progressbars,
} from "./download-page";
import type { FakeLocal } from "./fake-local";
import { check, createCamera, DESKTOP } from "./harness";
import { button } from "./page-actions";
import { runWithStack, type Stack } from "./stack";

const MOVED_TOLERANCE_PX = 0.5;
const MAX_CHIP_WIDTH_PX = 260;
const MIN_TARGET_PX = 44;
const capture = await createCamera();

type Boxes = Record<string, readonly number[]>;
/** The places of everything that a download must not move. */
const measure = (page: Page): Promise<Boxes> =>
  page.evaluate(() => {
    const SELECTORS = [
      "header",
      "header a[aria-label]:not([data-download-chip])",
      "[data-column-pager] > *",
      "[data-column-pager] a",
      "[role=dialog]",
      "[data-idea-content]",
      "[data-idea-content] > *",
      "[role=dialog] footer",
    ];
    const boxes = SELECTORS.flatMap((selector) =>
      [...document.querySelectorAll(selector)].map((element, index) => {
        const { x, y, width, height } = element.getBoundingClientRect();
        return [`${selector} ${index}`, [x, y, width, height]] as const;
      }),
    );
    return Object.fromEntries(boxes);
  });

const findMoved = (before: Boxes, after: Boxes): string[] =>
  [...new Set([...Object.keys(before), ...Object.keys(after)])].filter(
    (key) =>
      !before[key] ||
      !after[key] ||
      before[key].some(
        (value, index) => Math.abs(value - after[key]![index]!) > MOVED_TOLERANCE_PX,
      ),
  );

const measureViews = async (page: Page): Promise<Record<string, Boxes>> => {
  const views: Record<string, Boxes> = {};
  for (const [name, viewport] of Object.entries(VIEWPORTS)) {
    await page.setViewportSize(viewport);
    await page.waitForTimeout(400);
    views[name] = await measure(page);
  }
  await page.setViewportSize(DESKTOP);
  await page.waitForTimeout(400);
  return views;
};

const checkNothingMoved = async (
  page: Page,
  name: string,
  before: Record<string, Boxes>,
): Promise<void> => {
  const after = await measureViews(page);
  for (const width of Object.keys(VIEWPORTS)) {
    const moved = findMoved(before[width]!, after[width]!);
    const count = Object.keys(after[width]!).length;
    check(
      `${name}, ${width}: nothing moved`,
      moved.length === 0,
      moved.join("; ") || `${count} boxes`,
    );
  }
};

const checkCard = async (page: Page): Promise<void> => {
  const bar = progressbars(page);
  check(
    "Settings shows one progress bar and no chip",
    (await bar.count()) === 1 && (await chip(page).count()) === 0,
  );
  const text = await card(page).innerText();
  check(
    "the card tells percent, sizes, speed and time left",
    /34 % · 1,6 GB iš 4,7 GB/.test(text) && /B\/s · liko/.test(text),
    text.replaceAll("\n", " | "),
  );
  const value = await bar.getAttribute("aria-valuetext");
  check(
    "the progress bar has a value and a text",
    (await bar.getAttribute("aria-valuenow")) === "34" &&
      /34 %, 1,6 GB iš 4,7 GB/.test(value ?? ""),
    value,
  );
  for (const [name, viewport] of Object.entries(VIEWPORTS)) {
    await page.setViewportSize(viewport);
    await page.waitForTimeout(400);
    const bars = (await bar.boundingBox())!;
    const cancel = (await cancelButton(page).boundingBox())!;
    const gap = cancel.x - (bars.x + bars.width);
    const block = (await card(page).locator("[data-download-progress]").boundingBox())!;
    const offset = Math.abs(cancel.y + cancel.height / 2 - (block.y + block.height / 2));
    check(
      `${name}: cancel is 12 px from the bar, centred, and at least 44 px`,
      Math.abs(gap - 12) <= 0.5 && offset <= 0.5 && cancel.height >= MIN_TARGET_PX,
      `gap ${gap}, offset ${offset}, ${cancel.width}x${cancel.height}, bar ${bars.width}`,
    );
  }
  await page.setViewportSize(DESKTOP);
};

const checkChip = async (page: Page): Promise<void> => {
  for (const [name, viewport] of Object.entries(VIEWPORTS)) {
    await page.setViewportSize(viewport);
    await page.waitForTimeout(400);
    const { x, width, height } = (await chip(page).boundingBox())!;
    check(
      `${name}: the board has one small chip and no progress bar`,
      (await chip(page).count()) === 1 &&
        (await progressbars(page).count()) === 0 &&
        width <= MAX_CHIP_WIDTH_PX &&
        height >= MIN_TARGET_PX &&
        x + width <= viewport.width,
      `${width}x${height} at ${x}`,
    );
  }
  await page.setViewportSize(DESKTOP);
  const text = await chip(page).innerText();
  check("the chip tells the model and the percent", /Qwen3.5 9B\s+34 %/.test(text), text);
};

const walkByKeyboard = async (page: Page): Promise<void> => {
  await page.locator("body").focus();
  for (let left = 30; left > 0; left -= 1) {
    await page.keyboard.press("Tab");
    if ((await focusedLabel(page)).startsWith("Modelis „Qwen3.5 9B“")) break;
  }
  const ring = await chip(page).evaluate((element) => getComputedStyle(element).boxShadow);
  check("Tab reaches the chip with a visible focus", ring !== "none", await focusedLabel(page));
  await page.keyboard.press("Enter");
  await cancelButton(page).waitFor();
  check(
    "Enter opens the card and puts the keyboard there",
    (await focusedLabel(page)) === "Modelio „Qwen3.5 9B“ failai" && new URL(page.url()).hash === "",
    await focusedLabel(page),
  );
  const { y } = (await card(page).boundingBox())!;
  check("the card is on the screen", y > 0 && y < DESKTOP.height, Math.round(y));
  await page.keyboard.press("Tab");
  check(
    "the next Tab reaches cancel",
    (await focusedLabel(page)) === "Atšaukti „Qwen3.5 9B“ atsisiuntimą",
  );
  await page.keyboard.press("Escape");
  await page.waitForTimeout(300);
  check("Escape does not cancel the download", await cancelButton(page).isVisible());
};

const checkIdea = async (page: Page, before: Record<string, Boxes>): Promise<void> => {
  await openIdea(page);
  const dialog = page.getByRole("dialog");
  check(
    "the idea window has no progress bar and no chip",
    (await dialog.locator("[role=progressbar], progress, [data-download-chip]").count()) === 0,
  );
  const job = button(page, JOB);
  const reasonId = (await job.getAttribute("aria-describedby"))!.split(" ").at(-1);
  const reason = await page.locator(`[id="${reasonId}"]`).innerText();
  check(
    "the job button is disabled with the reason and the percent before a click",
    (await job.isDisabled()) && reason === "Modelis atsisiunčiamas: 34 %",
    reason,
  );
  await checkText(page, "idea");
  await job.scrollIntoViewIfNeeded();
  await capture(page, "download-idea");
  await page.locator("[data-idea-content]").evaluate((element) => element.scrollTo(0, 0));
  await closeIdea(page);
  await page.getByRole("link", { name: TITLE }).click();
  await page.locator("[data-idea-content]").waitFor();
  await checkNothingMoved(page, "idea during the download", before);
  await closeIdea(page);
};

const queueSecond = async (page: Page, local: FakeLocal): Promise<void> => {
  await agreeToDownload(page, embeddingModel.name);
  const waiting = card(page, embeddingModel.name);
  await waiting.getByText(/^Eilėje/).waitFor();
  await page.waitForTimeout(500);
  check(
    "a second download waits in a queue",
    !local.attempts.includes(embeddingModel.id),
    await waiting.innerText(),
  );
  await capture(page, "download-queue", waiting);
  await waiting.getByRole("button", { name: /^Atšaukti/ }).click();
  await waiting.getByRole("button", { name: /^Atsisiųsti/ }).waitFor();
  const caches = await page.evaluate(() => window.caches.keys());
  check(
    "a cancelled queue entry leaves nothing behind",
    !caches.includes(modelCache(embeddingModel.id)),
  );
};

const finishOnBoard = async (page: Page, local: FakeLocal, board: Record<string, Boxes>) => {
  const focused = await page.evaluate(() => {
    document.querySelector<HTMLElement>("[data-column-pager] a")?.focus();
    return document.activeElement?.textContent;
  });
  Object.assign(local.download!, { share: 1, isDone: true });
  await page.locator("[data-download-chip=finished]").waitFor();
  await page.screenshot({ path: "coverage/e2e/download-finished-chip.png" });
  check(
    "the end shows in the chip only: no notice, no dialog, no stolen focus",
    (await page.locator("[data-sonner-toast]").count()) === 0 &&
      (await page.locator("[role=dialog], [role=alertdialog]").count()) === 0 &&
      (await page.evaluate(() => document.activeElement?.textContent)) === focused,
    await chip(page).innerText(),
  );
  const heard = await announced(page).textContent();
  check(
    "a screen reader hears the end",
    heard === "Modelis „Qwen3.5 9B“ paruoštas naudoti.",
    heard,
  );
  await chip(page).waitFor({ state: "detached" });
  await checkNothingMoved(page, "board after the download", board);
  await capture(page, "download-board-after");
};

const useScreens = async (stack: Stack): Promise<void> => {
  const { page, local, script } = await openApp(stack, "download-screens");
  const board = await measureViews(page);
  await capture(page, "download-board-before");
  await page.getByRole("link", { name: TITLE }).click();
  await page.locator("[data-idea-content]").waitFor();
  const idea = await measureViews(page);
  await closeIdea(page);

  await openModels(page, stack);
  await pickLargeModel(page);
  await card(page).scrollIntoViewIfNeeded();
  const idle = (await card(page).boundingBox())!;
  await agreeToDownload(page);
  await cancelButton(page).waitFor();
  const heard = await announced(page).textContent();
  check("a screen reader hears the start", heard!.startsWith("Pradėtas"), heard);
  await advance(page, script, 0.345);
  const active = (await card(page).boundingBox())!;
  check(
    "the card keeps its place and height when the download starts",
    Math.abs(idle.y - active.y) <= 0.5 && Math.abs(idle.height - active.height) <= 0.5,
    `${idle.y}/${idle.height} -> ${active.y}/${active.height}`,
  );
  await checkCard(page);
  await checkText(page, "settings");
  await card(page).scrollIntoViewIfNeeded();
  await advance(page, script, 0.349);
  await capture(page, "download-settings", card(page));
  await queueSecond(page, local);
  check("a percent is never announced", !/%/.test((await announced(page).textContent()) ?? ""));

  await goToBoard(page);
  await chip(page).waitFor();
  await checkChip(page);
  await checkText(page, "board");
  await checkNothingMoved(page, "board during the download", board);
  await capture(page, "download-board");
  await checkIdea(page, idea);
  await walkByKeyboard(page);
  await goToBoard(page);
  await finishOnBoard(page, local, board);
  await openIdea(page);
  check("the job button works after the download", await button(page, JOB).isEnabled());
};

await runWithStack({ name: "model-download", portOffset: 16, hasRelay: false }, async (stack) => {
  await useScreens(stack);
});
