/** Opens every dialog, menu and page at desktop and phone width and looks for cut-off letters. */
import type { Page } from "playwright";
import { findClippedText } from "./clipping";
import { installFakeLocal } from "./fake-local";
import { check, DESKTOP, newDevice, outDir, PHONE } from "./harness";
import {
  addQuestionByHand,
  button,
  configureProvider,
  createIdeaNamed,
  chooseAction,
  MORE_ACTIONS,
  openAdvancedSettings,
  openFold,
  setStatus,
  statusButton,
  openModelList,
} from "./page-actions";
import { runWithStack, type Stack } from "./stack";

/** "J" reaches out of its box on the left, so it shows a missing padding first. */
const TITLE = "Jūrų žvejybos jūreivių jungtinė rezervacijos programėlė Jonavoje";
const TEXT = "Jei jūra rami, jūreivis jungiasi. ".repeat(12);
const SMALL_PHONE = { width: 320, height: 700 };
const ANIMATION_MS = 300;
const FOLD_COUNT = 5;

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

const auditFolds = async (page: Page): Promise<void> => {
  const titles = await page.locator("[data-fold] > h3 button > span:first-of-type").allInnerTexts();
  check("a ready idea has its folded parts", titles.length === FOLD_COUNT, titles.join(", "));
  for (const [index, title] of titles.entries()) {
    await openFold(page, title);
    await openEverything(page);
    await audit(page, `idea-${index + 1}`);
  }
};

const auditDialog = async (page: Page, name: string): Promise<void> => {
  await page.locator("[role=dialog]").nth(1).waitFor();
  await audit(page, `${name}-dialog`);
  await page.keyboard.press("Escape");
  await page.locator("[role=dialog]").nth(1).waitFor({ state: "detached" });
};

const importFinding = async (page: Page): Promise<void> => {
  await button(page, "Importuoti").click();
  await page
    .getByLabel("Radiniai JSON formatu")
    .fill(JSON.stringify([{ title: TITLE, detail: TEXT, fixPrompt: TEXT }]));
  await page.getByRole("dialog").last().getByRole("button", { name: "Importuoti" }).click();
  await page.locator("[data-item-status]").scrollIntoViewIfNeeded();
};

const auditIdea = async (page: Page, { url }: Stack): Promise<void> => {
  await page.goto(url);
  await button(page, "Nauja idėja").click();
  await audit(page, "new-idea");
  await page.keyboard.press("Escape");
  await createIdeaNamed(page, TITLE, TEXT);
  await audit(page, "board");
  await auditMenu(page, "idea-menu", () => button(page, /veiksmai/).click());

  await page.getByRole("link", { name: TITLE }).click();
  await audit(page, "idea-default");
  await openFold(page, "Vidinis kontekstas");
  await page.getByText("Prie aprašymo nėra pridėto vaizdo").waitFor();
  await page.getByText("Dar nėra priimtų sprendimų, kuriuos būtų galima lyginti").waitFor();
  const missingNotes = page.getByText(/^Modelis .* neatsisiųstas/);
  // The app first looks for the model in the browser, and says so.
  await missingNotes.first().waitFor();
  const missing = await missingNotes.count();
  check("an action says that its model is missing", missing > 0, `${missing} notes`);
  await auditMenu(page, "tier-menu", () =>
    page.getByRole("button", { name: "Aptarti idėją · pakopa vienam kartui" }).click(),
  );
  await addQuestionByHand(page, "Jei jūra audringa, ar jūreivis plaukia?");
  await setStatus(page, "Paruošta");
  await auditFolds(page);
  await auditMenu(page, "status-list", () => statusButton(page).click());
  await auditMenu(page, "more-actions", () => button(page, MORE_ACTIONS).click());
  await chooseAction(page, "Klausimas ranka");
  await auditDialog(page, "question");
  await button(page, "Eksportuoti").click();
  await auditDialog(page, "export");
  await button(page, "Importuoti").click();
  await auditDialog(page, "import");
  await importFinding(page);
  await audit(page, "verification-item");
  await setStatus(page, "Idėja");
};

const auditFailure = async (page: Page, { ai }: Stack): Promise<void> => {
  ai.failNext("Jungtis nutrūko");
  await button(page, "Aptarti idėją").click();
  await button(page, "Bandyti dar kartą").waitFor();
  await audit(page, "failed-job");
};

const auditSettings = async (page: Page, { url }: Stack): Promise<void> => {
  for (const tab of ["ai", "data", "stats"]) {
    await page.goto(`${url}/settings/${tab}`);
    await page.getByRole("heading", { name: "Nustatymai" }).waitFor();
    await page.waitForTimeout(2 * ANIMATION_MS);
    if (tab === "ai") await openAdvancedSettings(page);
    await openEverything(page);
    if (tab === "ai") {
      await page.getByRole("switch", { name: "Leisti automatinius mokamus darbus" }).click();
      await page.getByText("Įrašykite mėnesio biudžetą").waitFor();
    }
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
  await page.goto(`${url}/archive`);
  await page.getByText("Archyvas tuščias").waitFor();
  await audit(page, "archive-empty");
};

await runWithStack({ name: "clipping", portOffset: 10, hasRelay: false }, async (stack) => {
  await Promise.all([
    auditFirstRun(stack),
    openConfiguredApp(stack, "clipping-settings").then((page) => auditSettings(page, stack)),
    openConfiguredApp(stack, "clipping-idea").then(async (page) => {
      await auditIdea(page, stack);
      await auditFailure(page, stack);
    }),
  ]);
});
