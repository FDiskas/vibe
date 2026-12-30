import type { Page } from "playwright";

/** The step on the screen. The start of its key, for example "conflict:", limits it to one kind. */
export const step = (page: Page, key?: string) =>
  page.locator(key ? `[data-wizard-step^="${key}"]` : "[data-wizard-step]");

export const primary = (page: Page) => page.locator("[data-primary-action] button");

export const describeIdea = async (page: Page, text: string): Promise<void> => {
  await page.getByRole("button", { name: "Nauja idėja" }).first().click();
  await page.getByLabel("Aprašyk mintį savais žodžiais").fill(text);
};

/** The app opens the idea by itself, so nothing has to be looked for on the board. */
export const startIdea = async (page: Page, text: string): Promise<void> => {
  await describeIdea(page, text);
  await page.getByRole("button", { name: "Pradėti" }).click();
  await step(page).waitFor();
};

export const option = (page: Page, label: string) =>
  page.locator("[data-choice-cards] label").filter({ hasText: label });

export const openTab = (page: Page, name: string): Promise<void> =>
  page.getByRole("tab", { name }).click();

/** The question with this title stands on the screen. */
export const waitForQuestion = (page: Page, title: string): Promise<void> =>
  page.locator("#wizard-step-title", { hasText: title }).waitFor();
