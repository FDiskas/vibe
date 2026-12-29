/** Proves what a person sees: whole lists, letters and buttons, and notices that cover nothing. */
import type { BrowserContext, Page } from "playwright";
import { IDEA_STATUSES } from "@/shared/statuses";
import { check, createCamera, DESKTOP, newDevice, outDir, PHONE } from "./harness";
import { button, createIdeaNamed, section, typeInEditor } from "./page-actions";
import { runWithStack, type Stack } from "./stack";

const TITLE = "Įrašų programėlė";
const LOW_SCREEN = { width: 1280, height: 500 };
const WIDE_SCREEN = { width: 1920, height: 1080 };
const ANIMATION_MS = 500;
const SMALL_PHONE = { width: 360, height: 780 };
/** What the keyboard of an Android phone leaves of that screen. */
const ABOVE_KEYBOARD = { width: 360, height: 389 };
const capture = await createCamera();

const readFonts = async (context: BrowserContext, page: Page, selector: string) => {
  const devtools = await context.newCDPSession(page);
  await devtools.send("DOM.enable");
  await devtools.send("CSS.enable");
  const { root } = await devtools.send("DOM.getDocument");
  const { nodeId } = await devtools.send("DOM.querySelector", { nodeId: root.nodeId, selector });
  const { fonts } = await devtools.send("CSS.getPlatformFontsForNode", { nodeId });
  return fonts.map(({ familyName }) => familyName);
};

/** Finds controls whose visible edges belong to another element, so a press near the edge misses. */
const findCoveredControls = (page: Page): Promise<string[]> =>
  page.evaluate(() => {
    const EDGE_PX = 3;
    // oxlint-disable-next-line unicorn/consistent-function-scoping -- the page gets only this function
    const visiblePart = (element: Element) => {
      let { left, top, right, bottom } = element.getBoundingClientRect();
      [left, top] = [Math.max(left, 0), Math.max(top, 0)];
      [right, bottom] = [Math.min(right, innerWidth), Math.min(bottom, innerHeight)];
      for (let parent = element.parentElement; parent; parent = parent.parentElement) {
        if (getComputedStyle(parent).overflow === "visible") continue;
        const box = parent.getBoundingClientRect();
        [left, top] = [Math.max(left, box.left), Math.max(top, box.top)];
        [right, bottom] = [Math.min(right, box.right), Math.min(bottom, box.bottom)];
      }
      return { left, top, right, bottom };
    };
    const scope = [...document.querySelectorAll("[role=dialog]")].at(-1) ?? document.body;
    return [...scope.querySelectorAll<HTMLElement>("button:enabled, a[href], [role=combobox]")]
      .filter((element) => {
        if (element.closest("label, .markdown, .tiptap, [aria-hidden=true]")) return false;
        const { left, top, right, bottom } = visiblePart(element);
        if (right - left < 4 * EDGE_PX || bottom - top < 4 * EDGE_PX) return false;
        const [x, y] = [(left + right) / 2, (top + bottom) / 2];
        const points: ReadonlyArray<readonly [number, number]> = [
          [left + EDGE_PX, y],
          [right - EDGE_PX, y],
          [x, top + EDGE_PX],
          [x, bottom - EDGE_PX],
        ];
        return points.some(([px, py]) => !element.contains(document.elementFromPoint(px, py)));
      })
      .map((element) => (element.ariaLabel ?? element.textContent ?? "").trim().slice(0, 40));
  });

const checkPressAreas = async (page: Page, view: string): Promise<void> => {
  for (const viewport of [DESKTOP, PHONE]) {
    await page.setViewportSize(viewport);
    await page.waitForTimeout(ANIMATION_MS);
    const covered = await findCoveredControls(page);
    check(`9 ${view} ${viewport.width}px: whole controls react`, covered.length === 0, covered);
  }
  await page.setViewportSize(DESKTOP);
};

const lookAtEmptyBoard = async (context: BrowserContext, page: Page): Promise<void> => {
  await page.locator("#column-implementing").waitFor();
  const notes = await page.getByText("Idėjų čia nėra").count();
  check("10 every empty column says so", notes === IDEA_STATUSES.length, notes);
  const fonts = await readFonts(context, page, "#column-implementing");
  check("1 the column title uses the font of the app", fonts.join().startsWith("Noto Sans"), fonts);
  await capture(page, "board-empty");
};

const lookAtNewIdea = async (page: Page): Promise<void> => {
  await button(page, "Nauja idėja").click();
  await page.getByText("Įrašykite pavadinimą").waitFor();
  check("13 a disabled button tells why", await button(page, "Sukurti").isDisabled());
  const dialog = page.getByRole("dialog");
  check(
    "11 the description has a visible title",
    await dialog.getByText("Aprašymas", { exact: true }).isVisible(),
  );
  await typeInEditor(page, "Aprašymas", "Neprarask manęs");
  await button(page, "Išvalyti").click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Atšaukti" }).click();
  check("11 one press does not lose a draft", await dialog.getByText("Neprarask").isVisible());
  await capture(page, "new-idea-draft");
  await button(page, "Išvalyti").click();
  await button(page, "Išvalyti juodraštį").click();
  await dialog.getByText("Neprarask").waitFor({ state: "detached" });
  await page.keyboard.press("Escape");
  await dialog.waitFor({ state: "detached" });
};

const readBox = (page: Page, selector: string) =>
  page
    .locator(selector)
    .last()
    .evaluate((element) => {
      const { top, bottom } = element.getBoundingClientRect();
      return { top, bottom };
    });

const checkOpeningFocus = async (page: Page): Promise<void> => {
  const dialog = page.getByRole("dialog");
  await dialog.waitFor();
  await page.waitForTimeout(ANIMATION_MS);
  const isDialogFocused = await dialog.evaluate((element) => element === document.activeElement);
  const tooltips = await page.getByRole("tooltip").count();
  check("22 an opened idea has no active button", isDialogFocused && tooltips === 0, tooltips);
};

const lookAtNotices = async (page: Page): Promise<void> => {
  for (const status of ["Įgyvendinama", "Paruošta"]) {
    await button(page, /veiksmai/).click();
    await page.getByRole("menuitem", { name: status }).click();
  }
  await page.getByText("Perkelta į „Paruošta“").waitFor();
  await page.waitForTimeout(ANIMATION_MS);
  const notices = await page.locator("[data-sonner-toast]").count();
  check("12 a new notice replaces the old one", notices === 1, notices);
  await page.getByRole("link", { name: TITLE }).click();
  await checkOpeningFocus(page);
  for (const viewport of [DESKTOP, PHONE]) {
    await page.setViewportSize(viewport);
    await page.waitForTimeout(ANIMATION_MS);
    const dialog = await readBox(page, "[role=dialog]");
    const notice = await readBox(page, "[data-sonner-toast]");
    const isApart = dialog.bottom <= notice.top || notice.bottom <= dialog.top;
    check(
      `12 ${viewport.width}px: a notice covers no dialog`,
      isApart,
      JSON.stringify([dialog, notice]),
    );
    await page.screenshot({ path: `${outDir}/notice-${viewport.width}.png` });
  }
  await page.setViewportSize(DESKTOP);
  await page.locator("[data-sonner-toast]").getByRole("button", { name: "Atšaukti" }).click();
  const status = page.getByRole("combobox", { name: "Būsena" });
  await status.filter({ hasText: "Įgyvendinama" }).waitFor();
  check("12 a notice works while a dialog is open", await page.getByRole("dialog").isVisible());
};

const lookAtStatusList = async (page: Page): Promise<void> => {
  for (const viewport of [DESKTOP, LOW_SCREEN, PHONE]) {
    await page.setViewportSize(viewport);
    for (const status of ["Atšaukta", "Idėja", "Įgyvendinama"]) {
      await page.getByRole("combobox", { name: "Būsena" }).click();
      await page.getByRole("option", { name: status }).click();
      await page
        .locator("[role=listbox]")
        .getByRole("option")
        .first()
        .waitFor({ state: "detached" });
      await page.getByRole("combobox", { name: "Būsena" }).click();
      await page.waitForTimeout(ANIMATION_MS);
      const hidden = await page
        .locator("[role=listbox]")
        .getByRole("option")
        .evaluateAll((options) =>
          options
            .filter((option) => {
              const { left, top, bottom } = option.getBoundingClientRect();
              return [top + 2, bottom - 2].some(
                (y) => !option.contains(document.elementFromPoint(left + 20, y)),
              );
            })
            .map(({ textContent }) => textContent),
        );
      const size = `${viewport.width}x${viewport.height}`;
      check(`4 ${size}: the whole list shows at „${status}“`, hidden.length === 0, hidden);
      await page.keyboard.press("Escape");
      await page
        .locator("[role=listbox]")
        .getByRole("option")
        .first()
        .waitFor({ state: "detached" });
    }
  }
  await page.setViewportSize(DESKTOP);
};

const lookAtDialog = async (page: Page): Promise<void> => {
  await section(page, "Įgyvendinimas");
  await page.getByLabel("Nuoroda").fill("example.com");
  check("14 an unsaved link cannot be opened", (await page.getByText("Atverti").count()) === 0);
  await page.getByRole("button", { name: "Įrašyti", exact: true }).click();
  await page.getByText("Išsaugota", { exact: true }).waitFor();
  await section(page, "Klausimai");
  await button(page, "Klausimas ranka").waitFor();
  const manual = await page.getByRole("button", { name: "Klausimas ranka" }).count();
  check("15 one button adds a question", manual === 1, manual);
  await checkPressAreas(page, "idea");
  await page.setViewportSize(PHONE);
  await section(page, "Žodynas");
  await button(page, "Pridėti terminą").waitFor();
  check("a phone opens every section from one button", true);
  await capture(page, "idea-phone-section");
  await page.setViewportSize(DESKTOP);
  await section(page, "Klausimai");
  await capture(page, "idea-open");
  await button(page, "Eksportuoti").click();
  await page.getByText("Tikslus aprašymas dar nepatvirtintas").waitFor();
  check("18 a warning does not block a copy", await button(page, "Kopijuoti").isEnabled());
  await capture(page, "export-warnings");
  await page.keyboard.press("Escape");
};

const lookAtCancelledIdea = async (page: Page, url: string): Promise<void> => {
  await section(page, "Patikra");
  await button(page, "Pridėti punktą").click();
  await page.getByLabel("Problema").fill("Neveikia");
  await page.getByRole("button", { name: "Įrašyti", exact: true }).last().click();
  await page.locator("[data-item-status]").waitFor();
  await page.goto(url);
  const badge = page.getByText("Laukia patikros: 1");
  await badge.waitFor();
  check("16 the verification badge says what it counts", true);
  await button(page, /veiksmai/).click();
  await page.getByRole("menuitem", { name: "Atšaukta" }).click();
  await badge.waitFor({ state: "detached" });
  check("16 a cancelled idea has no verification badge", true);
};

const lookAtSettings = async (page: Page, url: string): Promise<void> => {
  await page.goto(url);
  await checkPressAreas(page, "board");
  await page.getByRole("link", { name: /atverti statistiką/ }).click();
  await page.getByRole("heading", { name: "Nustatymai" }).waitFor();
  check("17 the sync link leads to the statistics", page.url().endsWith("/settings/stats"));
  await page.getByText("Iš to duomenų bazė").waitFor();
  const masked = await page.locator("code").innerText();
  await button(page, "Rodyti visą paskyros ID").click();
  const full = await page.locator("code").innerText();
  check("8 the account id is hidden at first", masked.includes("••••") && !full.includes("•"));
  await button(page, "Slėpti paskyros ID").click();
  const bar = page.getByRole("progressbar");
  const fill = await bar.evaluate(
    (element) =>
      element.firstElementChild!.getBoundingClientRect().width /
      element.getBoundingClientRect().width,
  );
  const value = Number(await bar.getAttribute("aria-valuenow")) / 100;
  check("7 the bar fills to the real share", Math.abs(fill - value) < 0.01, `${fill} ${value}`);
  await capture(page, "stats");
  for (const tab of ["ai", "data", "stats"]) {
    await page.goto(`${url}/settings/${tab}`);
    await page.getByRole("heading", { name: "Nustatymai" }).waitFor();
    await checkPressAreas(page, `settings ${tab}`);
    await page.setViewportSize(WIDE_SCREEN);
    await page.waitForTimeout(ANIMATION_MS);
    await page.screenshot({ path: `${outDir}/wide-${tab}.png` });
    const { width } = (await page.getByRole("tabpanel").boundingBox())!;
    check(`20 ${tab}: the settings use the screen`, width / WIDE_SCREEN.width > 0.6, width);
  }
};

/** Playwright has no phone keyboard, so the screen gets the height that the keyboard leaves. */
const typeAboveKeyboard = async (page: Page, label: string, submit: string): Promise<void> => {
  await page.setViewportSize(SMALL_PHONE);
  const editor = page.getByRole("textbox", { name: label }).first();
  await editor.click();
  await page.setViewportSize(ABOVE_KEYBOARD);
  await page.waitForTimeout(ANIMATION_MS);
  await page.keyboard.type("Pirma eilutė");
  const isTextVisible = await editor.evaluate((element) => {
    const { left, top, bottom } = element.firstElementChild!.getBoundingClientRect();
    return [top + 2, bottom - 2].every((y) =>
      element.contains(document.elementFromPoint(left + 5, y)),
    );
  });
  check(`21 „${label}“: the text shows above the phone keyboard`, isTextVisible);
  const name = label.split(" ")[0]!.toLowerCase();
  await page.screenshot({ path: `${outDir}/keyboard-${name}.png` });
  const submitButton = page
    .getByRole("dialog")
    .getByRole("button", { name: submit, exact: true })
    .last();
  await submitButton.hover();
  check(
    `21 „${label}“: „${submit}“ is reachable above the keyboard`,
    await submitButton.isVisible(),
  );
};

const lookAboveKeyboard = async (page: Page, url: string): Promise<void> => {
  await page.goto(url);
  const viewport = await page.locator('meta[name="viewport"]').getAttribute("content");
  check(
    "21 the page shrinks above the phone keyboard",
    Boolean(viewport?.includes("interactive-widget=resizes-content")),
  );
  await button(page, "Nauja idėja").click();
  await page.setViewportSize(SMALL_PHONE);
  await page.waitForTimeout(ANIMATION_MS);
  const box = await readBox(page, "[role=dialog]");
  check(
    "21 a new idea takes the whole phone screen",
    box.top === 0 && box.bottom === SMALL_PHONE.height,
    JSON.stringify(box),
  );
  await page.getByLabel("Pavadinimas").fill("Telefono idėja");
  await typeAboveKeyboard(page, "Aprašymas", "Sukurti");
  await page.getByRole("button", { name: "Sukurti" }).click();
  await page.getByRole("dialog").waitFor({ state: "detached" });
  await page.getByRole("link", { name: "Telefono idėja" }).click();
  await typeAboveKeyboard(page, "Parašykite mintį arba klausimą", "Siųsti");
  const status = page.getByRole("combobox", { name: "Būsena" });
  const isAside = !(await status.isVisible());
  await page.setViewportSize(SMALL_PHONE);
  await status.waitFor();
  check("21 the status buttons step aside only while the keyboard is open", isAside);
  await page.setViewportSize(DESKTOP);
};

const run = async ({ browser, url }: Stack): Promise<void> => {
  const { context, page } = await newDevice(browser, "interface");
  await page.goto(url);
  await button(page, "Pradėti be DI").click();
  await lookAtEmptyBoard(context, page);
  await lookAtNewIdea(page);
  await createIdeaNamed(page, TITLE, "Įvestis ir įrašai.");
  await lookAtNotices(page);
  await lookAtStatusList(page);
  await lookAtDialog(page);
  await lookAtCancelledIdea(page, url);
  await lookAtSettings(page, url);
  await lookAboveKeyboard(page, url);
};

await runWithStack({ name: "interface", portOffset: 5 }, run);
