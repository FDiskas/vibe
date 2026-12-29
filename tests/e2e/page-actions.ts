import type { Page } from "playwright";
import { ACCESS_TOKEN } from "./stack";

export const button = (page: Page, name: string | RegExp) =>
  page.getByRole("button", { name }).first();

export const section = async (page: Page, name: string): Promise<void> => {
  const trigger = page.locator("h3 button", { hasText: name }).first();
  if ((await trigger.getAttribute("aria-expanded")) === "false") await trigger.click();
};

export const typeInEditor = async (page: Page, label: string, text: string): Promise<void> => {
  await page.getByRole("textbox", { name: label }).first().click();
  await page.keyboard.type(text);
};

/** Answers the question for the server token that a new browser gets on the board. */
export const giveAccessToken = async (page: Page): Promise<void> => {
  const dialog = page.getByRole("dialog", { name: "Prieiga prie DI" });
  await dialog.getByLabel("Serverio prieigos raktas").fill(ACCESS_TOKEN);
  await dialog.getByRole("button", { name: "Įrašyti" }).click();
  await dialog.waitFor({ state: "hidden" });
};

export const createIdeaNamed = async (page: Page, title: string, text = ""): Promise<void> => {
  await button(page, "Nauja idėja").click();
  await page.getByLabel("Pavadinimas").fill(title);
  if (text) await typeInEditor(page, "Aprašymas", text);
  await page.getByRole("button", { name: "Sukurti" }).click();
  await page.getByRole("link", { name: title }).waitFor();
};
