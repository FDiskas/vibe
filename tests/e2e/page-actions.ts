import type { Page } from "playwright";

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

export const createIdeaNamed = async (page: Page, title: string, text = ""): Promise<void> => {
  await button(page, "Nauja idėja").click();
  await page.getByLabel("Pavadinimas").fill(title);
  if (text) await typeInEditor(page, "Aprašymas", text);
  await page.getByRole("button", { name: "Sukurti" }).click();
  await page.getByRole("dialog").waitFor({ state: "detached" });
  await page.getByRole("link", { name: title }).waitFor();
};

interface ProviderSettings {
  readonly url: string;
  readonly aiUrl: string;
  readonly model: string;
  readonly key?: string;
}

/** Sets up the scripted provider without a connection test, so no request is sent yet. */
export const configureProvider = async (
  page: Page,
  { url, aiUrl, model, key = "e2e-fake-key" }: ProviderSettings,
): Promise<void> => {
  await page.goto(`${url}/settings/ai`);
  await page.locator("#provider").click();
  await page.getByRole("option", { name: /suderinamas/i }).click();
  await page.getByLabel("Adresas").fill(aiUrl);
  await page.getByLabel("API raktas").fill(key);
  await page.getByRole("button", { name: "Įrašyti" }).last().click();
  await button(page, "Modelis").click();
  await button(page, model).click();
};

export const addQuestionByHand = async (page: Page, title: string): Promise<void> => {
  await button(page, "Klausimas ranka").click();
  await page.getByLabel("Klausimas", { exact: true }).fill(title);
  await page.getByRole("button", { name: "Pridėti", exact: true }).click();
  await page.locator("[data-question-status]").filter({ hasText: title }).waitFor();
};

export const decideByHand = async (page: Page, title: string, decision: string): Promise<void> => {
  const question = page.locator('[data-question-status="open"]').filter({ hasText: title });
  await question.getByRole("button", { name: "Sprendimas ranka" }).click();
  await question.getByRole("textbox", { name: "Sprendimas", exact: true }).click();
  await page.keyboard.insertText(decision);
  await question.getByRole("button", { name: "Įrašyti sprendimą" }).click();
  await question.waitFor({ state: "detached" });
};

/** Looks at the open dialog in each frame. The returned function tells in how many frames it was gone. */
export const watchDialog = async (page: Page): Promise<() => Promise<number>> => {
  const watch = await page.evaluateHandle(() => {
    const dialog = document.querySelector("[role=dialog]");
    const state = { framesGone: 0, isWatching: true };
    const look = (): void => {
      const isShown = dialog?.isConnected && dialog.getClientRects().length > 0;
      if (!isShown) state.framesGone += 1;
      if (state.isWatching) requestAnimationFrame(look);
    };
    look();
    return state;
  });
  return () =>
    watch.evaluate((state) => {
      state.isWatching = false;
      return state.framesGone;
    });
};
