/** What both scenarios of a model download do on the page. */
import type { Page } from "playwright";
import { curatedModelsFor } from "@/features/local/curated-models";
import { findClippedText } from "./clipping";
import { installFakeHub } from "./fake-hub";
import { installFakeLocal, type ScriptedDownload } from "./fake-local";
import { check, DESKTOP, newDevice, PHONE } from "./harness";
import { configureProvider, createIdeaNamed, openAdvancedSettings, openFold } from "./page-actions";
import type { Stack } from "./stack";

export const TITLE = "Atsisiuntimo idėja";
export const JOB = "Generuoti · Terminų rinkimas";
const VERIFIED = curatedModelsFor({ hasF16: true });
const idOf = (name: string): string => VERIFIED.find((model) => model.name === name)!.id;
export const QWEN_9B = idOf("Qwen3.5 9B");
export const QWEN_4B = idOf("Qwen3.5 4B");

export const chip = (page: Page) => page.locator("[data-download-chip]");
export const card = (page: Page, name = "Qwen3.5 9B") =>
  page.getByRole("group", { name: `Modelio „${name}“ failai` });
export const progressbars = (page: Page) => page.getByRole("progressbar");
export const cancelButton = (page: Page) => card(page).getByRole("button", { name: /^Atšaukti/ });
export const picker = (page: Page) => page.getByRole("button", { name: /^Lokalus modelis:/ });
export const announced = (page: Page) => page.locator("[data-download-announcer]");
export const focusedLabel = (page: Page): Promise<string> =>
  page.evaluate(() => document.activeElement?.ariaLabel ?? document.activeElement?.tagName ?? "");

export const openModels = async (page: Page, { url }: Stack): Promise<void> => {
  await page.goto(`${url}/settings/ai`);
  await openAdvancedSettings(page);
  await picker(page).waitFor();
};

/** Moves inside the app, because a page load would end the download. */
export const goToBoard = (page: Page): Promise<void> =>
  page.getByRole("link", { name: "Lenta" }).click();
export const openIdea = async (page: Page): Promise<void> => {
  await page.getByRole("link", { name: TITLE }).click();
  await openFold(page, "Vidinis kontekstas");
};
export const closeIdea = async (page: Page): Promise<void> => {
  await page.keyboard.press("Escape");
  await page.getByRole("dialog").waitFor({ state: "detached" });
};

export const openApp = async (stack: Stack, name: string) => {
  const { context, page } = await newDevice(stack.browser, name);
  const local = await installFakeLocal(context, { downloaded: [QWEN_4B], isScripted: true });
  await installFakeHub(context);
  await page.goto(stack.url);
  await configureProvider(page, { url: stack.url, aiUrl: stack.ai.url, model: "fake-model" });
  await page.goto(stack.url);
  await createIdeaNamed(page, TITLE, "Aprašymas.");
  return { context, page, local, script: local.download! };
};

export const pickLargeModel = async (page: Page): Promise<void> => {
  await picker(page).click();
  await page
    .locator("[data-slot=popover-content] button[aria-pressed]", { hasText: "Qwen3.5 9B" })
    .click();
  await page.getByRole("button", { name: "Lokalus modelis: Qwen3.5 9B" }).waitFor();
};

export const agreeToDownload = async (page: Page, name = "Qwen3.5 9B"): Promise<void> => {
  await card(page, name)
    .getByRole("button", { name: /^Atsisiųsti/ })
    .click();
  await page.getByRole("button", { name: "Sutinku atsisiųsti" }).click();
};

export const advance = async (
  page: Page,
  script: ScriptedDownload,
  share: number,
): Promise<void> => {
  const STEPS = 5;
  const from = script.share;
  for (let step = 1; step <= STEPS; step += 1) {
    script.share = from + ((share - from) * step) / STEPS;
    await page.waitForTimeout(450);
  }
  await page.waitForTimeout(600);
};

export const VIEWPORTS = { desktop: DESKTOP, phone: PHONE };

export const checkText = async (page: Page, name: string): Promise<void> => {
  for (const viewport of Object.values(VIEWPORTS)) {
    await page.setViewportSize(viewport);
    await page.waitForTimeout(400);
    const clipped = await findClippedText(page);
    check(`${name}, ${viewport.width} px: no cut text`, clipped.length === 0, clipped.join("; "));
  }
  await page.setViewportSize(DESKTOP);
};
