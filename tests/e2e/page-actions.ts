import type { Locator, Page } from "playwright";

export const button = (page: Page, name: string | RegExp) =>
  page.getByRole("button", { name }).first();

/** The list of the provider. The local model has a list of its own with a similar name. */
export const openModelList = (page: Page): Promise<void> =>
  page.getByRole("button", { name: "Modelis", exact: true }).click();

/** Opens a part of the idea that stays closed until somebody needs it. */
export const openFold = async (page: Page, title: string): Promise<void> => {
  const trigger = page.locator("[data-fold] > h3 button", { hasText: title });
  await trigger.waitFor();
  if ((await trigger.getAttribute("aria-expanded")) === "false") await trigger.click();
};

export const MORE_ACTIONS = "Daugiau veiksmų";

/** Starts an action that is not the main step of the idea. */
export const chooseAction = async (page: Page, name: string): Promise<void> => {
  await button(page, MORE_ACTIONS).click();
  await page.getByRole("menuitem", { name }).click();
  await page.getByRole("menu").waitFor({ state: "detached" });
};

export const chooseActionOnTier = async (page: Page, name: string, tier: string): Promise<void> => {
  await button(page, MORE_ACTIONS).click();
  await page.getByRole("menuitem", { name: /Pakopa vienam kartui/ }).click();
  await page.getByRole("menuitemradio", { name: tier }).click();
  await page.getByRole("menuitem", { name }).click();
  await page.getByRole("menu").first().waitFor({ state: "detached" });
};

export const statusButton = (page: Page, status?: string) =>
  page.getByRole("button", { name: status ? `Būsena: ${status}` : /^Būsena: / });

export const setStatus = async (page: Page, status: string): Promise<void> => {
  await statusButton(page).click();
  await page.getByRole("menuitem", { name: status }).click();
  await statusButton(page, status).waitFor();
};

export const openAdvancedSettings = async (page: Page): Promise<void> => {
  const toggle = page.getByRole("button", { name: "Išplėstiniai" });
  await toggle.waitFor();
  if ((await toggle.getAttribute("aria-expanded")) === "false") await toggle.click();
};

/** Opens an advanced settings block that starts closed. */
export const openBlock = async (page: Page, name: string): Promise<void> => {
  await openAdvancedSettings(page);
  const trigger = page.locator("h2 button", { hasText: name });
  await trigger.waitFor();
  if ((await trigger.getAttribute("aria-expanded")) === "false") await trigger.click();
};

/** The line under a button that names its tier, model and price. */
export const routeOf = async (target: Locator): Promise<string> => {
  const [id] = (await target.getAttribute("aria-describedby"))!.split(" ");
  return target.page().locator(`[id="${id}"]`).innerText();
};

/** Picks another tier for the next job of a button. */
export const chooseTier = async (page: Page, label: string, tier: string): Promise<void> => {
  await page.getByRole("button", { name: `${label} · pakopa vienam kartui` }).click();
  await page.getByRole("menuitemradio", { name: tier }).last().click();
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
  await openModelList(page);
  await button(page, model).click();
};

export const addQuestionByHand = async (page: Page, title: string): Promise<void> => {
  await chooseAction(page, "Klausimas ranka");
  await page.getByLabel("Klausimas", { exact: true }).fill(title);
  await page.getByRole("button", { name: "Pridėti", exact: true }).click();
  // Only the first open question is in sight, the others wait behind one line.
  const question = page.locator("[data-question-status]").filter({ hasText: title });
  await question.waitFor({ state: "attached" });
  // The next click must not land while the window still fades out.
  await page.getByRole("dialog", { name: "Naujas klausimas" }).waitFor({ state: "detached" });
};

export const decideByHand = async (page: Page, title: string, decision: string): Promise<void> => {
  const question = page.locator('[data-question-status="open"]').filter({ hasText: title });
  await question.waitFor({ state: "attached" });
  if (!(await question.isVisible()))
    await page.locator("summary", { hasText: "Kiti atviri klausimai" }).click();
  const row = question.getByRole("button", { name: title });
  if ((await row.getAttribute("aria-expanded")) === "false") await row.click();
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
