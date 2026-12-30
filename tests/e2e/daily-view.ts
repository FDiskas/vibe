/** Proves that each screen shows one next step, and that a keyboard and a phone reach everything. */
import type { Page } from "playwright";
import { findWeakText } from "./contrast";
import { check, createCamera, DESKTOP, newDevice, PHONE } from "./harness";
import {
  addQuestionByHand,
  button,
  closeIdea,
  configureProvider,
  createIdeaNamed,
  decideByHand,
  openAdvancedSettings,
  openIdea as openByTitle,
  openPart,
  setStatus,
  statusButton,
} from "./page-actions";
import { runWithStack, type Stack } from "./stack";
import { openTab, primary as primaryButton, step } from "./wizard-actions";

const TITLE = "Kasdienė idėja";
const PRIMARY = {
  Idėja: "Gauti pirmą klausimą",
  Klausimai: "Gauti pirmą klausimą",
  Paruošta: "Paruošti aprašymą",
  Baigta: "Perkelti į archyvą",
};
const COLUMN_NAMES = Object.keys(PRIMARY);
/** What belongs to the advanced settings, and a model name or a long price. */
const MACHINERY =
  /Vidinis kontekstas|Vidinė santrauka|žurnalas|Žodynas|fake-model|Pakopa|\d,\d{3,} €/;
const ADVANCED = [
  "Modelis kiekvienam darbui",
  "Darbas šiame įrenginyje",
  "Idėjos vidus",
  "Šio įrenginio modeliai",
  "DI užklausų žurnalas",
  "Kainų lentelė",
];
const BASIC = ["DI tiekėjas", "Modelis", "Atsakymų kokybė", "Automatika ir biudžetas", "Išvaizda"];
const MIN_TARGET_PX = 44;
const SCROLL_MS = 700;
const capture = await createCamera();

const openIdea = (page: Page): Promise<void> => openByTitle(page, TITLE);
const undo = (page: Page, notice: string): Promise<void> =>
  page
    .locator("[data-sonner-toast]", { hasText: notice })
    .getByRole("button", { name: "Atšaukti" })
    .click();
const focusedText = (page: Page): Promise<string> =>
  page.evaluate(
    () => document.activeElement?.ariaLabel ?? document.activeElement?.textContent?.trim() ?? "",
  );

const countSolidButtons = (page: Page): Promise<number> =>
  page.getByRole("dialog").locator("[data-slot=button][data-variant=default]").count();

const lookAtStatuses = async (page: Page): Promise<void> => {
  await openIdea(page);
  for (const [index, [status, action]] of Object.entries(PRIMARY).entries()) {
    if (index > 0) await setStatus(page, status);
    await primaryButton(page).filter({ hasText: action }).waitFor();
    const solid = await countSolidButtons(page);
    check(`${status}: „${action}“ is the only main button`, solid === 1, solid);
    const content = await page.getByRole("dialog").innerText();
    check(
      `${status}: no machinery on the screen`,
      !MACHINERY.test(content),
      MACHINERY.exec(content)?.[0] ?? "",
    );
    await capture(page, `daily-${index + 1}`);
  }
  await setStatus(page, "Klausimai");
  await addQuestionByHand(page, "Kas moka?");
  await openTab(page, "Žingsnis");
  await page.getByRole("heading", { name: "Kas moka?" }).waitFor();
  check("an open question is the next step", (await primaryButton(page).innerText()) === "Toliau");
};

const exportEarly = async (page: Page): Promise<void> => {
  await openPart(page, "Kiti veiksmai");
  await button(page, "Eksportuoti").click();
  await step(page, "export").waitFor();
  await page.getByRole("button", { name: "Atsakyti" }).waitFor();
  check(
    "an early export names what is open, offers the fix and still works",
    await button(page, /^Kopijuoti/).isEnabled(),
  );
  await capture(page, "early-export");
  await page.getByRole("button", { name: "Atsakyti" }).click();
  await page.getByRole("heading", { name: "Kas moka?" }).waitFor();
  check("the fix leads to the question itself", true);
  await decideByHand(page, "Kas moka?", "Moka klientas.");
  await statusButton(page, "Paruošta").waitFor();
  check("the last answer moves the idea to Paruošta without a status change", true);
  await closeIdea(page);
};

/** No mouse here: every step is a key press. */
const walkByKeyboard = async (page: Page): Promise<void> => {
  const press = (key: string): Promise<void> => page.keyboard.press(key);
  const card = page.locator("[data-column-pager]").getByRole("link", { name: TITLE });
  await card.focus();
  await press("Enter");
  await page.getByRole("dialog").waitFor();
  const reached: string[] = [];
  const tabTo = async (name: RegExp): Promise<void> => {
    for (let left = 40; left > 0; left -= 1) {
      await press("Tab");
      const text = await focusedText(page);
      if (!name.test(text)) continue;
      reached.push(text);
      const hasRing = await page.evaluate(
        () => getComputedStyle(document.activeElement!).boxShadow !== "none",
      );
      check(`the keyboard reaches „${text}“ with a visible focus`, hasRing);
      return;
    }
    throw new Error(`Tab never reached ${name}`);
  };
  await tabTo(/^Būsena: Paruošta/);
  await press("Enter");
  await page.getByRole("menuitem", { name: "Baigta" }).waitFor();
  await press("Escape");
  await page.getByRole("menu").waitFor({ state: "detached" });
  check(
    "Esc closes the status menu and gives the focus back",
    (await focusedText(page)).startsWith("Būsena"),
  );
  await tabTo(/^Žingsnis$/);
  await tabTo(/^Žingsniai$/);
  await press("Enter");
  await page.getByRole("list", { name: "Žingsniai" }).waitFor();
  await press("Enter");
  await page.getByRole("heading", { name: "Kas moka?" }).waitFor();
  await page.getByRole("list", { name: "Žingsniai" }).waitFor({ state: "detached" });
  check("the keyboard goes back to an earlier step", true, reached.join(", "));
  await press("Escape");
  await page.getByRole("dialog").waitFor({ state: "detached" });
  await page.waitForFunction((title) => document.activeElement?.textContent === title, TITLE);
  check("Esc closes the idea and returns to its card", true);
  await press("Enter");
  await page.getByRole("heading", { name: "Kas moka?" }).waitFor();
  check("the idea opens again on the same step", true);
  await closeIdea(page);
};

const moveWithoutDrag = async (page: Page): Promise<void> => {
  const cardMenu = button(page, `Idėjos „${TITLE}“ veiksmai`);
  const inColumn = (status: string) =>
    page.getByRole("region", { name: status }).getByRole("link", { name: TITLE });
  await cardMenu.click();
  await page.getByRole("menuitem", { name: "Baigta" }).click();
  await inColumn("Baigta").waitFor();
  await undo(page, "Perkelta į „Baigta“");
  await inColumn("Paruošta").waitFor();
  check("a card moves by its menu, and an undo returns it", true);
  await cardMenu.click();
  await page.getByRole("menuitem", { name: "Į archyvą" }).click();
  await page.getByRole("link", { name: "Archyvas (1)" }).waitFor();
  await undo(page, "Idėja perkelta į archyvą");
  await page.getByRole("link", { name: "Archyvas (0)" }).waitFor();
  await inColumn("Paruošta").waitFor();
  check("an archived card returns to its column by an undo, and the count follows", true);
};

const swipeOnPhone = async (page: Page): Promise<void> => {
  await page.setViewportSize(PHONE);
  const pager = page.locator("[data-column-pager]");
  const indicator = page.getByRole("navigation", { name: "Lentos stulpeliai" });
  const inView = () =>
    pager.locator("section").evaluateAll((columns) =>
      columns
        .map((column) => column.getBoundingClientRect())
        .filter(({ left, right }) => right > 0 && left < innerWidth)
        .map(({ left, right }) => [Math.round(left), Math.round(innerWidth - right)]),
    );
  for (const name of COLUMN_NAMES) {
    await indicator.getByRole("button", { name }).click();
    await page.waitForTimeout(SCROLL_MS);
    const current = await indicator.locator("[aria-current=true]").innerText();
    const [box, ...others] = await inView();
    check(
      `phone: „${name}“ fills the screen alone with equal margins`,
      current.includes(name) && others.length === 0 && box?.[0] === box?.[1],
      `${current.replaceAll("\n", " ")} ${JSON.stringify(box)}`,
    );
  }
  await pager.evaluate((element) =>
    element.scrollTo({ left: innerWidth * 0.8, behavior: "instant" }),
  );
  await page.waitForTimeout(SCROLL_MS);
  const [box, ...others] = await inView();
  check("phone: a swipe that stops halfway snaps to one column", others.length === 0, box);
  await page.setViewportSize(DESKTOP);
};

const measureAlignment = async (page: Page): Promise<void> => {
  const columns = await page.locator("[data-column-pager] section").evaluateAll((sections) =>
    sections.map((section) => {
      const { top, bottom, width } = section.getBoundingClientRect();
      return [top, bottom, width].map(Math.round).join("/");
    }),
  );
  check(
    "desktop: four equal columns on one line",
    columns.length === 4 && new Set(columns).size === 1,
    columns.join(" "),
  );
  await openIdea(page);
  await openTab(page, "Visa idėja");
  await page.locator("[data-fold]").first().waitFor();
  const lefts = await page
    .getByRole("dialog")
    .evaluate((dialog) =>
      [
        ...dialog.querySelectorAll(
          "h2, [aria-label^='Būsena:'], [role=tablist], [data-idea-content] section > div > h3, [data-fold]",
        ),
      ].map((element) => Math.round(element.getBoundingClientRect().left)),
    );
  check(
    "idea: every block starts on one line",
    lefts.length > 5 && new Set(lefts).size === 1,
    lefts.join(" "),
  );
  const heights = await page
    .locator("header button, [data-idea-content] button, [data-idea-content] summary")
    .evaluateAll((elements) => elements.map((element) => element.getBoundingClientRect().height));
  check(
    "idea: every control is high enough",
    heights.every((height) => height >= MIN_TARGET_PX),
    Math.min(...heights),
  );
  await closeIdea(page);
};

const lookAtSettings = async (page: Page, url: string): Promise<void> => {
  for (const tab of ["ai", "data"]) {
    await page.goto(`${url}/settings/${tab}`);
    await page.getByRole("heading", { name: "Nustatymai" }).waitFor();
    await page.waitForTimeout(SCROLL_MS);
    await capture(page, `basic-settings-${tab}`);
  }
  await page.goto(`${url}/settings/ai`);
  const headings = page.locator("[data-testid=advanced-settings] h2");
  await button(page, "Išplėstiniai").waitFor();
  const basic = await page.locator("main [data-slot=card-title]").allInnerTexts();
  check("the usual settings have only what everybody needs", basic.join() === BASIC.join(), basic);
  check("the advanced settings start closed", (await headings.count()) === 0);
  await openAdvancedSettings(page);
  await page.reload();
  await headings.first().waitFor();
  const names = (await headings.allInnerTexts()).join(" ");
  check(
    "this device remembers them open, with all their parts",
    ADVANCED.every((name) => names.includes(name)),
    names,
  );
};

const checkContrast = async (page: Page, url: string): Promise<void> => {
  for (const theme of ["Šviesi", "Tamsi"]) {
    await page.goto(`${url}/settings/ai`);
    await page.getByText(theme, { exact: true }).click();
    await page.waitForTimeout(SCROLL_MS);
    const weak = { settings: await findWeakText(page), board: [""], idea: [""], whole: [""] };
    await page.goto(url);
    await page.getByRole("link", { name: TITLE }).first().waitFor();
    weak.board = await findWeakText(page);
    await capture(page, `board-${theme === "Tamsi" ? "dark" : "light"}`);
    await openIdea(page);
    await statusButton(page).waitFor();
    await page.waitForTimeout(SCROLL_MS);
    weak.idea = await findWeakText(page);
    await capture(page, `idea-${theme === "Tamsi" ? "dark" : "light"}`);
    await openPart(page, "Kiti veiksmai");
    await page.waitForTimeout(SCROLL_MS);
    weak.whole = await findWeakText(page);
    for (const [view, texts] of Object.entries(weak))
      check(
        `${theme} ${view}: every text has enough contrast`,
        texts.length === 0,
        texts.join("; "),
      );
  }
};

const countMoving = async (page: Page, url: string): Promise<number> => {
  await page.goto(url);
  // The window opens fast, so nothing may wait between the press and the count.
  await page.locator("[data-column-pager]").getByRole("link", { name: TITLE }).click();
  return page.evaluate(
    () =>
      new Promise<number>((resolve) => {
        let most = 0;
        const end = performance.now() + 200;
        const look = (): void => {
          const moving = document
            .getAnimations()
            .filter(({ effect }) => Number(effect?.getComputedTiming().duration) > 1);
          most = Math.max(most, moving.length);
          if (performance.now() < end) requestAnimationFrame(look);
          else resolve(most);
        };
        look();
      }),
  );
};

const checkReducedMotion = async (page: Page, url: string): Promise<void> => {
  const usual = await countMoving(page, url);
  await page.emulateMedia({ reducedMotion: "reduce" });
  const reduced = await countMoving(page, url);
  check("less motion on request", usual > 0 && reduced === 0, `${usual} usual, ${reduced} reduced`);
};

const run = async ({ browser, url, ai }: Stack): Promise<void> => {
  const { page } = await newDevice(browser, "daily");
  await configureProvider(page, { url, aiUrl: ai.url, model: "fake-model" });
  await page.goto(url);
  await createIdeaNamed(page, TITLE, "Trumpas aprašymas.");
  await lookAtStatuses(page);
  await exportEarly(page);
  await walkByKeyboard(page);
  await moveWithoutDrag(page);
  await swipeOnPhone(page);
  await measureAlignment(page);
  await lookAtSettings(page, url);
  await checkContrast(page, url);
  await checkReducedMotion(page, url);
  check("looking around costs nothing", ai.requests.length === 0, ai.requests.length);
};

await runWithStack({ name: "daily", portOffset: 15, hasRelay: false }, run);
