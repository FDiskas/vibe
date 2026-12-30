/** Opens every dialog, menu and page at desktop and phone width and looks for cut-off letters. */
import type { Page } from "playwright";
import { findClippedText } from "./clipping";
import { optionsFor, QUESTION_TITLES } from "./fake-ai";
import { installFakeLocal } from "./fake-local";
import { check, DESKTOP, newDevice, outDir, PHONE } from "./harness";
import {
  button,
  chooseAction,
  configureProvider,
  createIdeaNamed,
  openAdvancedSettings,
  openIdea,
  openInternals,
  openModelList,
  openStep,
  statusButton,
} from "./page-actions";
import { runWithStack, type Stack } from "./stack";
import { openTab, option, primary, step, waitForQuestion } from "./wizard-actions";

/** "J" reaches out of its box on the left, so it shows a missing padding first. */
const TITLE = "Jūrų žvejybos jūreivių jungtinė rezervacijos programėlė Jonavoje";
const TEXT = "Jei jūra rami, jūreivis jungiasi. ".repeat(12);
const SMALL_PHONE = { width: 320, height: 700 };
const ANIMATION_MS = 300;
const [FIRST, SECOND] = QUESTION_TITLES;
const CONFLICT = {
  statementA: optionsFor(FIRST!).options[0]!.decision,
  labelA: "Q1",
  statementB: optionsFor(SECOND!).options[0]!.decision,
  labelB: "Q2",
  topic: TITLE,
  recommended: "A",
  recommendedReason: TEXT,
};
const RECOMMENDATION = [
  {
    area: "stack",
    choice: "React 19",
    alternatives: [{ name: "Svelte 5", tradeOff: TEXT }],
    tradeOff: TEXT,
    sources: [],
  },
];

const findSidewaysScroll = (page: Page): Promise<string[]> =>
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

/** The page hides or scrolls away a group that is wider than its place, so the page width does not show it. */
const findWideGroups = (page: Page): Promise<string[]> =>
  page.evaluate(() =>
    [...document.querySelectorAll<HTMLElement>("[data-slot=toggle-group]")]
      .filter(
        (group) =>
          group.getBoundingClientRect().right >
          group.parentElement!.getBoundingClientRect().right + 1,
      )
      .map((group) => `${group.ariaLabel} ${group.offsetWidth}px`),
  );

const audit = async (page: Page, name: string): Promise<void> => {
  const original = page.viewportSize() ?? DESKTOP;
  for (const viewport of [DESKTOP, PHONE, SMALL_PHONE]) {
    await page.setViewportSize(viewport);
    await page.waitForTimeout(ANIMATION_MS);
    const clipped = await findClippedText(page);
    check(`${name} ${viewport.width}px: no clipped text`, clipped.length === 0, clipped.join("; "));
    const wide = await findSidewaysScroll(page);
    check(`${name} ${viewport.width}px: no sideways scroll`, wide.length === 0, wide.join("; "));
    const groups = await findWideGroups(page);
    check(`${name} ${viewport.width}px: button groups fit`, groups.length === 0, groups.join("; "));
    await page.screenshot({ path: `${outDir}/clipping-${name}-${viewport.width}.png` });
    for (const [index, card] of (await page.locator("main [data-slot=card]").all()).entries())
      await card.screenshot({ path: `${outDir}/card-${name}-${index}-${viewport.width}.png` });
  }
  await page.setViewportSize(original);
  await page.waitForTimeout(ANIMATION_MS);
};

/** A menu closes when the window changes its size, so it opens again for each width. */
const auditMenu = async (page: Page, name: string, open: () => Promise<void>): Promise<void> => {
  for (const viewport of [DESKTOP, PHONE, SMALL_PHONE]) {
    await page.setViewportSize(viewport);
    await page.waitForTimeout(ANIMATION_MS);
    await open();
    await page.waitForTimeout(ANIMATION_MS);
    const clipped = await findClippedText(page);
    check(`${name} ${viewport.width}px: no clipped text`, clipped.length === 0, clipped.join("; "));
    await page.screenshot({ path: `${outDir}/clipping-${name}-${viewport.width}.png` });
    await page.keyboard.press("Escape");
    await page.waitForTimeout(ANIMATION_MS);
  }
  await page.setViewportSize(DESKTOP);
};

/** Closed parts of a section or a settings page hide their text from the audit. */
const openEverything = async (page: Page): Promise<void> => {
  await page.evaluate(() => {
    for (const details of document.querySelectorAll("details")) details.open = true;
  });
  const closed = page.locator(
    "h2 button[aria-expanded=false], [data-question-status] button[aria-expanded=false], button[aria-label='Daugiau formatavimo']",
  );
  while ((await closed.count()) > 0) await closed.first().click();
};

const auditDialog = async (page: Page, name: string): Promise<void> => {
  await page.locator("[role=dialog]").nth(1).waitFor();
  await audit(page, `${name}-dialog`);
  await page.keyboard.press("Escape");
  await page.locator("[role=dialog]").nth(1).waitFor({ state: "detached" });
};

const auditStep = async (page: Page, name: string): Promise<void> => {
  await step(page, name).waitFor();
  await openEverything(page);
  await audit(page, `step-${name}`);
};

const answerQuestions = async (page: Page, { ai }: Stack): Promise<void> => {
  await audit(page, "step-start");
  await button(page, "Gauti pirmą klausimą").click();
  await waitForQuestion(page, FIRST!);
  await option(page, "Kitaip").click();
  await auditStep(page, "question");
  await option(page, "Tik nariai").click();
  await primary(page).click();
  await step(page, "description").waitFor();
  await chooseAction(page, "Ieškoti dar vieno klausimo");
  await openTab(page, "Žingsnis");
  await waitForQuestion(page, SECOND!);
  await primary(page).click();
  await step(page, "description").waitFor();
  ai.plantConflict = true;
  await chooseAction(page, "Tikrinti prieštaravimus");
  await openTab(page, "Žingsnis");
  await auditStep(page, "conflict");
  ai.plantConflict = false;
  await primary(page).click();
};

const finishIdea = async (page: Page): Promise<void> => {
  await button(page, "Paruošti aprašymą").click();
  await button(page, "Patvirtinti").waitFor();
  await auditStep(page, "description");
  await button(page, "Patvirtinti").click();
  await button(page, "Patikrinti įgyvendinamumą").click();
  await page.locator("[data-technology-area]").first().waitFor();
  await auditStep(page, "analysis");
  await button(page, /^Priimti visas/).click();
  await auditStep(page, "export");
  await button(page, "Kopijuoti").click();
  await openStep(page, "Įgyvendinimas");
  await page.getByLabel("Produkto adresas").fill(`example.com/${"rezervacija".repeat(8)}`);
  await button(page, "Įrašyti nuorodą").click();
  await button(page, "Įrašyti patikros rezultatą").click();
  const dialog = page.getByRole("dialog").last();
  await dialog.getByRole("textbox").fill(`- [x] ${TITLE}\n- [ ] ${TEXT}`);
  await dialog.getByRole("checkbox").nth(1).waitFor();
  await audit(page, "import-dialog");
  await dialog.getByRole("button", { name: "Įrašyti punktus (2)" }).click();
  await page.locator("[data-item-status]").nth(1).waitFor();
  await auditStep(page, "build");
  await button(page, "Užbaigti idėją").click();
  await auditStep(page, "done");
};

const auditIdea = async (page: Page, stack: Stack): Promise<void> => {
  stack.ai.conflict = CONFLICT;
  stack.ai.recommendation = RECOMMENDATION;
  await page.goto(stack.url);
  await button(page, "Nauja idėja").click();
  await audit(page, "new-idea");
  await page.keyboard.press("Escape");
  await createIdeaNamed(page, TITLE, TEXT);
  await audit(page, "board");
  await auditMenu(page, "idea-menu", () => button(page, /veiksmai/).click());
  await openIdea(page, TITLE);
  await answerQuestions(page, stack);
  await finishIdea(page);
  await auditMenu(page, "step-list", () => button(page, "Žingsniai").click());
  await auditMenu(page, "status-list", () => statusButton(page).click());
  await openTab(page, "Visa idėja");
  await openEverything(page);
  await audit(page, "whole-idea");
  await chooseAction(page, "Įrašyti klausimą pačiam");
  await auditDialog(page, "question");
  await openTab(page, "Aptarimas");
  await openEverything(page);
  await audit(page, "discussion");
};

const auditFailure = async (page: Page, { ai }: Stack): Promise<void> => {
  ai.failNext("Jungtis nutrūko");
  await button(page, "Gauti Amber nuomonę").click();
  await button(page, "Bandyti dar kartą").waitFor();
  await audit(page, "failed-job");
};

const auditInternals = async (page: Page, { url }: Stack): Promise<void> => {
  await page.goto(url);
  await createIdeaNamed(page, TITLE, TEXT);
  await openInternals(page, url, "Vidinis kontekstas");
  await page.getByText("Prie aprašymo nėra pridėto vaizdo").waitFor();
  await page.getByText("Dar nėra priimtų sprendimų, kuriuos būtų galima lyginti").waitFor();
  const missingNotes = page.getByText(/^Modelis .* neatsisiųstas/);
  // The app first looks for the model in the browser, and says so.
  await missingNotes.first().waitFor();
  const missing = await missingNotes.count();
  check("an action says that its model is missing", missing > 0, `${missing} notes`);
  await auditMenu(page, "tier-menu", () =>
    page
      .getByRole("button", { name: /pakopa vienam kartui/ })
      .first()
      .click(),
  );
};

const auditSettings = async (page: Page, { url }: Stack): Promise<void> => {
  for (const tab of ["ai", "data", "stats"]) {
    await page.goto(`${url}/settings/${tab}`);
    await page.getByRole("heading", { name: "Nustatymai" }).waitFor();
    await page.waitForTimeout(2 * ANIMATION_MS);
    if (tab === "ai") await openAdvancedSettings(page);
    await openEverything(page);
    await audit(page, `settings-${tab}`);
  }
  await page.goto(`${url}/settings/ai`);
  await auditMenu(page, "provider-list", () => page.locator("#provider").click());
  await auditMenu(page, "model-list", () => openModelList(page));
  await page.goto(`${url}/settings/data`);
  await button(page, "Rodyti frazę").click();
  await audit(page, "confirm-dialog");
};

const openConfiguredApp = async (stack: Stack, name: string): Promise<Page> => {
  const { context, page } = await newDevice(stack.browser, name);
  await installFakeLocal(context, { downloaded: [] });
  await page.goto(stack.url);
  await configureProvider(page, { url: stack.url, aiUrl: stack.ai.url, model: "fake-model" });
  return page;
};

const auditFirstRun = async ({ browser, url }: Stack): Promise<void> => {
  const { page } = await newDevice(browser, "clipping-first-run");
  await page.goto(url);
  await button(page, "Nauja idėja").waitFor();
  await openEverything(page);
  await audit(page, "first-run");
  await page.goto(`${url}/archyvas`);
  await page.getByText("Archyvas tuščias").waitFor();
  await audit(page, "archive-empty");
};

await runWithStack({ name: "clipping", portOffset: 10, hasRelay: false }, async (stack) => {
  await Promise.all([
    auditFirstRun(stack),
    openConfiguredApp(stack, "clipping-settings").then((page) => auditSettings(page, stack)),
    openConfiguredApp(stack, "clipping-internals").then((page) => auditInternals(page, stack)),
    openConfiguredApp(stack, "clipping-idea").then(async (page) => {
      await auditIdea(page, stack);
      await auditFailure(page, stack);
    }),
  ]);
});
