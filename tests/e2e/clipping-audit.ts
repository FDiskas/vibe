/** Opens every dialog, menu and page at desktop and phone width and looks for cut-off letters. */
import type { Page } from "playwright";
import { findClippedText } from "./clipping";
import { installFakeLocal } from "./fake-local";
import { check, DESKTOP, newDevice, outDir, PHONE } from "./harness";
import { addQuestionByHand, button, configureProvider, createIdeaNamed } from "./page-actions";
import { runWithStack, type Stack } from "./stack";

/** "J" reaches out of its box on the left, so it shows a missing padding first. */
const TITLE = "Jūrų žvejybos jūreivių jungtinė rezervacijos programėlė Jonavoje";
const TEXT = "Jei jūra rami, jūreivis jungiasi. ".repeat(12);
const SMALL_PHONE = { width: 320, height: 700 };
const ANIMATION_MS = 300;

/** The dialogs of an idea, each with a status that offers it. */
const DIALOGS = [
  { name: "question", opener: "Klausimas ranka", status: "Klausimai" },
  { name: "export", opener: "Eksportuoti", status: "Įgyvendinama" },
  { name: "import", opener: "Importuoti", status: "Baigta" },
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
      .filter((element) => !element.closest("pre, .markdown, .tiptap"))
      .map((element) => `${element.tagName}.${element.className.toString().slice(0, 40)}`),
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

const openAllSections = async (page: Page): Promise<void> => {
  const closed = page.locator("h3 button[aria-expanded=false]");
  await closed.first().waitFor();
  while ((await closed.count()) > 0) await closed.first().click();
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
  await openAllSections(page);
  check(
    "an idea without questions has one question action",
    (await page.getByRole("button", { name: "Generuoti klausimus" }).count()) === 1 &&
      (await page.getByRole("button", { name: "Atnaujinti klausimus" }).count()) === 0,
  );
  await page.getByText("Prie aprašymo nėra pridėto vaizdo").waitFor();
  await page.getByText("Dar nėra priimtų sprendimų, kuriuos būtų galima lyginti").waitFor();
  const missing = await page.getByText(/^Modelis .* neatsisiųstas/).count();
  check("a disabled action says that its model is missing", missing > 0, `${missing} notes`);
  await addQuestionByHand(page, "Jei jūra audringa, ar jūreivis plaukia?");
  check(
    "an idea with questions has one question action",
    (await page.getByRole("button", { name: "Generuoti klausimus" }).count()) === 0 &&
      (await page.getByRole("button", { name: "Atnaujinti klausimus" }).count()) === 1,
  );
  await audit(page, "idea");
  await auditMenu(page, "status-list", () =>
    page.getByRole("combobox", { name: "Būsena" }).click(),
  );
  await auditMenu(page, "info-tip", () => button(page, "Paaiškinimas").click());
  for (const { name, opener, status } of DIALOGS) {
    await page.getByRole("combobox", { name: "Būsena" }).click();
    await page.getByRole("option", { name: status }).click();
    await button(page, opener).click();
    await page.locator("[role=dialog]").nth(1).waitFor();
    await audit(page, `${name}-dialog`);
    await page.keyboard.press("Escape");
    await page.locator("[role=dialog]").nth(1).waitFor({ state: "detached" });
  }
};

const auditFailure = async (page: Page, { ai }: Stack): Promise<void> => {
  await openAllSections(page);
  ai.failNext("Jungtis nutrūko");
  await button(page, "Aptarti idėją").click();
  await button(page, "Bandyti dar kartą").waitFor();
  await audit(page, "failed-job");
};

const auditSettings = async (page: Page, { url }: Stack): Promise<void> => {
  for (const tab of ["ai", "data", "stats", "appearance"]) {
    await page.goto(`${url}/settings/${tab}`);
    await page.getByRole("heading", { name: "Nustatymai" }).waitFor();
    await page.waitForTimeout(2 * ANIMATION_MS);
    if (tab === "ai") {
      await page.getByRole("switch", { name: "Leisti automatinius mokamus darbus" }).click();
      await page.getByText("Įrašykite mėnesio biudžetą").waitFor();
    }
    await audit(page, `settings-${tab}`);
  }
  await page.goto(`${url}/settings/ai`);
  await auditMenu(page, "provider-list", () => page.locator("#provider").click());
  await auditMenu(page, "model-list", () => button(page, "Modelis").click());
  await page.goto(`${url}/settings/data`);
  await button(page, "Rodyti frazę").click();
  await audit(page, "confirm-dialog");
};

const openConfiguredApp = async (stack: Stack, name: string): Promise<Page> => {
  const { context, page } = await newDevice(stack.browser, name);
  await installFakeLocal(context, { isDownloaded: false });
  await page.goto(stack.url);
  await button(page, "Pradėti be DI").click();
  await configureProvider(page, { url: stack.url, aiUrl: stack.ai.url, model: "fake-model" });
  return page;
};

const auditOnboarding = async ({ browser, url }: Stack): Promise<void> => {
  const { page } = await newDevice(browser, "clipping-onboarding");
  await page.goto(url);
  await button(page, "Pradėti be DI").waitFor();
  await audit(page, "onboarding");
};

await runWithStack({ name: "clipping", portOffset: 10 }, async (stack) => {
  await Promise.all([
    auditOnboarding(stack),
    openConfiguredApp(stack, "clipping-settings").then((page) => auditSettings(page, stack)),
    openConfiguredApp(stack, "clipping-idea").then(async (page) => {
      await auditIdea(page, stack);
      await auditFailure(page, stack);
    }),
  ]);
});
