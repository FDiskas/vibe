import type { Locator, Page } from "playwright";
import { openTab, option, primary, startIdea, step } from "./wizard-actions";

const MESSAGE = "Parašykite mintį arba klausimą";

export const button = (page: Page, name: string | RegExp) =>
  page.getByRole("button", { name }).first();

/** The list of the provider. The local model has a list of its own with a similar name. */
export const openModelList = (page: Page): Promise<void> =>
  page.getByRole("button", { name: "Modelis", exact: true }).click();

/** Opens a closed part of the whole idea. */
const openDisclosure = async (page: Page, title: string | RegExp): Promise<void> => {
  const details = page.locator("details", {
    has: page.locator(":scope > summary", { hasText: title }),
  });
  await details.last().waitFor();
  if ((await details.last().getAttribute("open")) === null)
    await details.last().locator("> summary").click();
};

/** Opens a closed part of the idea as a document, for example its history. */
export const openPart = async (page: Page, title: string | RegExp): Promise<void> => {
  await openTab(page, "Visa idėja");
  await openDisclosure(page, title);
};

/** Starts an action that is not the next step of the idea. */
export const chooseAction = async (page: Page, name: string): Promise<void> => {
  await openPart(page, "Kiti veiksmai");
  await button(page, name).click();
};

/** Goes back to a step that is already done, or ahead to the next one. */
export const openStep = async (page: Page, name: string | RegExp): Promise<void> => {
  await openTab(page, "Žingsnis");
  await button(page, "Žingsniai").click();
  await page.getByRole("list", { name: "Žingsniai" }).getByRole("button", { name }).click();
};

/** Asks for an opinion about the idea, again and again if needed. An answer needs a new message. */
export const askAmber = async (page: Page): Promise<void> => {
  await openTab(page, "Aptarimas");
  await page.getByRole("textbox", { name: MESSAGE }).waitFor();
  const ask = button(page, /^(Gauti Amber nuomonę|Bandyti dar kartą|Gauti atsakymą)/);
  // Just after an answer the old button still shows for a moment, but it cannot be pressed.
  const isReady = (await ask.isVisible()) && (await ask.isEnabled());
  if (!isReady) await sendMessage(page, "Ar tikrai verta?");
  await ask.click();
};

/** The part of the settings that shows what Amber does for one idea behind the scenes. */
export const openInternals = async (page: Page, url: string, part: string): Promise<void> => {
  await page.goto(`${url}/settings/ai`);
  await openInternalPart(page, part);
};

/** The same on settings that are already open, because a page load would end a download. */
export const openInternalPart = async (page: Page, part: string): Promise<void> => {
  await openBlock(page, "Idėjos vidus");
  await openDisclosure(page, part);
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

const SAVE_MS = 500;

/** Chooses the tier of one kind of job, and when it starts. */
export const setTier = async (
  page: Page,
  url: string,
  { work, tier, trigger }: { work: string; tier: string; trigger?: "auto" | "manual" | "off" },
): Promise<void> => {
  await page.goto(`${url}/settings/ai`);
  await openBlock(page, "Modelis kiekvienam darbui");
  await page.getByRole("radio", { name: `${work} · ${tier}` }).click();
  if (trigger) await page.getByLabel(`${work} · paleidimas`).selectOption(trigger);
  await page.waitForTimeout(SAVE_MS);
};

/** Chooses how much Amber does by itself. */
export const setLevel = async (page: Page, url: string, level: string): Promise<void> => {
  await page.goto(`${url}/settings/ai`);
  await option(page, level).click();
  await page.waitForTimeout(SAVE_MS);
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

export const closeIdea = async (page: Page): Promise<void> => {
  await page.keyboard.press("Escape");
  await page.getByRole("dialog").waitFor({ state: "detached" });
};

export const openIdea = async (page: Page, title: string): Promise<void> => {
  await page.locator("[data-column-pager]").getByRole("link", { name: title }).first().click();
  await page.getByRole("dialog").getByRole("tablist").first().waitFor();
};

export const renameIdea = async (page: Page, title: string): Promise<void> => {
  await button(page, "Keisti pavadinimą").click();
  await page.getByLabel("Pavadinimas", { exact: true }).fill(title);
  await button(page, "Įrašyti pavadinimą").click();
  await page.getByRole("dialog", { name: title }).waitFor();
};

export const sendMessage = async (page: Page, text: string): Promise<void> => {
  await openTab(page, "Aptarimas");
  await typeInEditor(page, MESSAGE, text);
  await button(page, "Siųsti").click();
  await page.getByText(text).first().waitFor();
};

/** A new idea with a title of its own, seen from the board. */
export const createIdeaNamed = async (page: Page, title: string, text = title): Promise<void> => {
  await startIdea(page, text);
  await renameIdea(page, title);
  await closeIdea(page);
  await page.getByRole("link", { name: title }).first().waitFor();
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
  await chooseAction(page, "Įrašyti klausimą pačiam");
  const dialog = page.getByRole("dialog", { name: "Naujas klausimas" });
  await dialog.getByLabel("Klausimas", { exact: true }).fill(title);
  await dialog.getByRole("button", { name: "Pridėti", exact: true }).click();
  // The next click must not land while the window still fades out.
  await dialog.waitFor({ state: "detached" });
};

const MOST_SKIPPED = 6;

const answerInOwnWords = async (page: Page, title: string, decision: string): Promise<void> => {
  const heading = page.locator("#wizard-step-title");
  await heading.filter({ hasText: title }).waitFor();
  await option(page, "Kitaip").click();
  await page.getByRole("textbox", { name: "Jūsų atsakymas" }).fill(decision);
  await primary(page).click();
  await heading.filter({ hasNotText: title }).waitFor();
};

/** Answers in own words. The questions that stand before this one are put off. */
export const decideByHand = async (page: Page, title: string, decision: string): Promise<void> => {
  await openTab(page, "Žingsnis");
  const heading = page.locator("#wizard-step-title");
  await step(page, "question:").waitFor();
  for (let left = MOST_SKIPPED; left > 0; left -= 1) {
    const shown = await heading.innerText();
    if (shown === title) break;
    await button(page, "Praleisti").click();
    await heading.filter({ hasNotText: shown }).waitFor();
  }
  await answerInOwnWords(page, title, decision);
};

/** A question about the work itself is no step of the path, so it is answered from the document. */
export const decideMetaByHand = async (
  page: Page,
  title: string,
  decision: string,
): Promise<void> => {
  await openTab(page, "Visa idėja");
  const question = page.locator("[data-question-role]").filter({ hasText: title });
  await question.getByRole("button", { name: "Atsakyti" }).click();
  await answerInOwnWords(page, title, decision);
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
