/** Proves the word diff of a proposed description: marks, collapsing, navigation, themes and sizes. */
import type { Locator, Page } from "playwright";
import { findClippedText } from "./clipping";
import { findWeakText } from "./contrast";
import { check, DESKTOP, newDevice, outDir, PHONE, waitForAnimations } from "./harness";
import { button, configureProvider, createIdeaNamed, openIdea, openStep } from "./page-actions";
import { runWithStack, type Stack } from "./stack";
import { step } from "./wizard-actions";

const TITLE = "Rezervacijų programėlė";
const SMALL_PHONE = { width: 320, height: 700 };
const SUMMARY =
  "3 pastraipos pakeistos, 1 pastraipa pridėta, 1 pastraipa pašalinta, 1 pastraipa perkelta, 11 žodžių pridėta, 10 pašalinta, formatavimas pakeistas 2 vietose";
const SETTLE_MS = 300;
const CHANGE_COUNT = 10;
const EXPAND = "Rodyti visą pastraipą";

const readFixture = (name: string): Promise<string> =>
  Bun.file(new URL(`../fixtures/${name}`, import.meta.url)).text();
const before = await readFixture("description-before.md");
const after = await readFixture("description-after.md");

const panelOf = (page: Page): Locator =>
  step(page, "description").filter({ hasText: "Ar aprašymas tikslus?" });

const checkList = (name: string, found: ReadonlyArray<string>): void =>
  check(name, found.length === 0, found.join("; "));

const offerDescription = async (page: Page, { ai }: Stack, description: string): Promise<void> => {
  ai.nextAnswer = JSON.stringify({ description });
  await button(page, /^(Paruošti aprašymą|Parašyti iš naujo)/).click();
  await panelOf(page).waitFor();
};

const prepareDiff = async (page: Page, stack: Stack): Promise<void> => {
  await configureProvider(page, { url: stack.url, aiUrl: stack.ai.url, model: "fake-model" });
  await page.goto(stack.url);
  await createIdeaNamed(page, TITLE, "Laikinas tekstas.");
  await openIdea(page, TITLE);
  await button(page, "Tęsti be klausimų").click();
  await offerDescription(page, stack, before.trim());
  await button(page, "Patvirtinti").click();
  await panelOf(page).waitFor({ state: "detached" });
  await openStep(page, "Aprašymas");
  await offerDescription(page, stack, after.trim());
  await page.getByRole("tab", { name: "Pakeitimai" }).click();
  await page.locator("[data-diff-summary]").waitFor();
};

const checkWords = async (page: Page): Promise<void> => {
  const panel = panelOf(page);
  const summary = await panel.locator("[data-diff-summary]").innerText();
  check("the summary tells the scale", summary === SUMMARY, summary);
  const row = panel.locator("[data-diff-block=changed]").first();
  const [removed, added] = [
    await row.locator("del").allInnerTexts(),
    await row.locator("ins").allInnerTexts(),
  ];
  check(
    "only the changed words are marked",
    removed.join() === "telefonu,30 minučių" && added.join() === "programėlėje,45 minutes,trumpą",
    `${removed.join()} → ${added.join()}`,
  );
  const looks = await row.evaluate((element) =>
    ["del", "ins"].map((tag) => getComputedStyle(element.querySelector(tag)!).textDecorationLine),
  );
  check("the marks differ without color", looks.join() === "line-through,underline", looks.join());
  const labels = await panel.locator("[data-diff-block] [data-slot=badge]").allInnerTexts();
  check(
    "moves and formatting have their labels",
    labels.includes("Perkelta") &&
      labels.filter((text) => text.startsWith("Formatavimas")).length === 2,
    labels.join(" | "),
  );
};

const checkCollapsing = async (page: Page): Promise<void> => {
  const row = panelOf(page).locator("[data-diff-block=changed]").first();
  const text = row.locator("p");
  const collapsed = await text.innerText();
  const marks = await row.locator("[data-change]").count();
  const expand = row.getByRole("button", { name: EXPAND });
  await expand.focus();
  await page.keyboard.press("Enter");
  const collapse = row.getByRole("button", { name: "Rodyti tik pakeitimus" });
  await collapse.waitFor();
  const expanded = await text.evaluate((element) => {
    const copy = element.cloneNode(true) as Element;
    for (const gone of copy.querySelectorAll("del")) gone.remove();
    return copy.textContent.replace(/\s+/g, " ").trim();
  });
  const paragraph = after.split("\n").find((line) => line.startsWith("Klientas"))!;
  check("the expanded paragraph is whole", expanded === paragraph, expanded);
  check(
    "the collapsed one is shorter and keeps every mark",
    collapsed.length < paragraph.length && marks === (await row.locator("[data-change]").count()),
    `${collapsed.length} of ${paragraph.length} chars, ${marks} marks`,
  );
  await collapse.click();
  await expand.waitFor();
};

const checkNavigation = async (page: Page): Promise<void> => {
  const panel = panelOf(page);
  const next = panel.getByRole("button", { name: "Kitas pakeitimas" });
  await next.focus();
  const visited: number[] = [];
  const unseen: number[] = [];
  for (let press = 0; press < CHANGE_COUNT; press += 1) {
    await page.keyboard.press("Enter");
    const seen = await panel.evaluate((element) => {
      const changes = [...element.querySelectorAll("[data-change]")];
      const outlined = changes.filter((change) => change.getAnimations().length > 0);
      const last = outlined.toSorted(
        (a, b) =>
          Number(b.getAnimations()[0]!.startTime ?? Infinity) -
          Number(a.getAnimations()[0]!.startTime ?? Infinity),
      )[0]!;
      const box = last.getClientRects()[0]!;
      const top = document.elementFromPoint(box.left + 4, box.top + box.height / 2);
      return { index: changes.indexOf(last), isOnTop: last.contains(top) };
    });
    visited.push(seen.index);
    if (!seen.isOnTop) unseen.push(seen.index);
    if (press === 1 || press === 7)
      await page.screenshot({ path: `${outDir}/diff-outline-${press + 1}.png` });
    await waitForAnimations(page);
  }
  const expected = Array.from({ length: CHANGE_COUNT }, (_, index) => index);
  check("next visits every change in order", visited.join() === expected.join(), visited.join());
  check("no visited change is covered or out of sight", unseen.length === 0, unseen.join());
  const total = await panel.locator("[data-change]").count();
  check("the count is the number of marks", total === CHANGE_COUNT, total);
  const status = await panel.getByRole("status").innerText();
  check("the position is told", status.startsWith(`${CHANGE_COUNT} iš ${CHANGE_COUNT}`), status);
  const hasFocusRing = await next.evaluate(
    (element) =>
      element.matches(":focus-visible") && getComputedStyle(element).boxShadow !== "none",
  );
  check("the button keeps a visible focus", hasFocusRing);
  await panel.getByRole("button", { name: "Ankstesnis pakeitimas" }).click();
  const back = await panel.getByRole("status").innerText();
  check("previous goes back", back.startsWith(`${CHANGE_COUNT - 1} iš`), back);
};

const checkLayout = async (page: Page, name: string): Promise<void> => {
  for (const viewport of [DESKTOP, PHONE, SMALL_PHONE]) {
    await page.setViewportSize(viewport);
    await page.waitForTimeout(SETTLE_MS);
    const label = `${name} ${viewport.width}px`;
    checkList(`${label}: no clipped text`, await findClippedText(page));
    const overflow = await panelOf(page).evaluate((panel) => {
      const wide = [panel, ...panel.querySelectorAll("*")].filter(
        (element) =>
          !element.matches(".sr-only") &&
          element.scrollWidth > element.clientWidth + 1 &&
          element.clientWidth > 0,
      );
      const root = document.documentElement;
      return [
        ...wide.map((element) => `${element.tagName}.${element.className.toString().slice(0, 40)}`),
        ...(root.scrollWidth > root.clientWidth ? ["page"] : []),
      ];
    });
    checkList(`${label}: no horizontal scroll`, overflow);
    await panelOf(page).evaluate((panel) => panel.scrollIntoView({ block: "start" }));
    await page.screenshot({ path: `${outDir}/diff-${name}-${viewport.width}.png` });
    // The dialog scrolls inside, so a tall window shows the whole diff in one picture.
    await page.setViewportSize({ width: viewport.width, height: 3200 });
    await page.waitForTimeout(SETTLE_MS);
    await panelOf(page).screenshot({ path: `${outDir}/diff-${name}-${viewport.width}-whole.png` });
  }
  await page.setViewportSize(DESKTOP);
};

const THEMES = { light: "Šviesi", dark: "Tamsi" } as const;

const checkTheme = async (page: Page, url: string, name: keyof typeof THEMES): Promise<void> => {
  const ideaUrl = page.url();
  await page.goto(`${url}/settings/ai`);
  await page.getByText(THEMES[name], { exact: true }).click();
  await page.goto(ideaUrl);
  await page.getByRole("tab", { name: "Pakeitimai" }).click();
  await page.locator("[data-diff-summary]").waitFor();
  await waitForAnimations(page);
  checkList(`${name}: every text has enough contrast`, await findWeakText(page));
  await checkLayout(page, `${name}-collapsed`);
  for (const expand of await panelOf(page).getByRole("button", { name: EXPAND }).all())
    await expand.click();
  checkList(`${name} expanded: every text has enough contrast`, await findWeakText(page));
  await checkLayout(page, `${name}-expanded`);
};

/** The other two tabs show the same two texts, and looking at the diff stores nothing. */
const checkOtherTabs = async (page: Page): Promise<void> => {
  const panel = panelOf(page);
  await page.getByRole("tab", { name: "Naujas" }).click();
  const result = await panel.locator(".markdown").innerText();
  await page.getByRole("tab", { name: "Ankstesnis" }).click();
  const original = await panel.locator(".markdown").innerText();
  check(
    "the result and the current text stay as they were",
    result.includes("45 minutes") && original.includes("30 minučių"),
  );
};

const openDiff = async (stack: Stack, name: string): Promise<Page> => {
  const { page } = await newDevice(stack.browser, name);
  await prepareDiff(page, stack);
  return page;
};

await runWithStack({ name: "diff", portOffset: 21, hasRelay: false }, async (stack) => {
  // Both devices script the next answer of the same provider, so they prepare one after the other.
  const light = await openDiff(stack, "diff-light");
  const dark = await openDiff(stack, "diff-dark");
  await Promise.all([
    checkTheme(dark, stack.url, "dark"),
    checkWords(light)
      .then(() => checkCollapsing(light))
      .then(() => checkNavigation(light))
      .then(() => checkTheme(light, stack.url, "light"))
      .then(() => checkOtherTabs(light)),
  ]);
});
