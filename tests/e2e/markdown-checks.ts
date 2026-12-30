/** Reads a page as a person sees it and looks for Markdown that was not rendered. */
import type { Page } from "playwright";
import { findClippedText, findSidewaysScroll } from "./clipping";
import { check, DESKTOP, outDir, PHONE, waitForAnimations } from "./harness";

const SETTLE_MS = 300;

/** Marks in code are part of the code, and a text field shows the text as it is stored. */
const findMarks = (page: Page): Promise<string[]> =>
  page.evaluate(() => {
    const found: string[] = [];
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      const { data, parentElement } = node as Text;
      if (parentElement!.closest("code, pre, script, style, textarea, [contenteditable=true]"))
        continue;
      if (/\*\*|__|`/.test(data)) found.push(data.trim().slice(0, 80));
    }
    for (const element of document.querySelectorAll("[aria-label], [title]")) {
      const name = `${element.ariaLabel ?? ""} ${element.getAttribute("title") ?? ""}`;
      if (/\*\*|__|`/.test(name)) found.push(`name: ${name.trim()}`);
    }
    return found;
  });

/** Everything in rendered content that could run code or change the page around it. */
const findActiveContent = (page: Page): Promise<string[]> =>
  page.evaluate(() => {
    const found = "hacked" in window ? ["a script ran"] : [];
    for (const element of document.querySelectorAll(".markdown *, .markdown-inline *")) {
      if (element.closest(".tiptap")) continue;
      const names = element.getAttributeNames();
      const href = element.getAttribute("href");
      const isUnsafe =
        /^(SCRIPT|IMG|IFRAME|STYLE|FORM|INPUT|BUTTON)$/.test(element.tagName) ||
        names.some((name) => name.startsWith("on") || name === "style" || name === "id") ||
        (href !== null &&
          (!/^(https?|mailto):/.test(href) || element.getAttribute("target") !== "_blank"));
      if (isUnsafe) found.push(element.outerHTML.slice(0, 120));
    }
    return found;
  });

const boldWords = (page: Page): Promise<string[]> =>
  page
    .locator("strong")
    .evaluateAll((all) =>
      all
        .filter((element) => element.checkVisibility() && !element.closest(".sr-only"))
        .map(({ textContent }) => textContent.replace("ryšk-", "")),
    );

/** Block elements would break a line that holds only words. */
const findBlocksInLines = (page: Page): Promise<string[]> =>
  page
    .locator(".markdown-inline")
    .evaluateAll((all) =>
      all.flatMap((element) =>
        [...element.querySelectorAll("p, div, ul, ol, table, h1, h2, h3, h4, pre, blockquote")].map(
          ({ outerHTML }) => outerHTML.slice(0, 80),
        ),
      ),
    );

/** The rows of a part can arrive after the part itself, which then starts closed again. */
const openDetails = async (page: Page): Promise<void> => {
  const closed = page.locator("details:not([open])");
  do {
    await page.waitForTimeout(SETTLE_MS);
    await closed.evaluateAll((all) => all.forEach((details) => details.setAttribute("open", "")));
    await page.waitForTimeout(SETTLE_MS);
  } while ((await closed.count()) > 0);
};

const checkNone = (name: string, found: ReadonlyArray<string>): void =>
  check(name, found.length === 0, found.join(" | "));

/** Checks one view at both widths. The surfaces are the names of the bold words it must show. */
export const auditView = async (
  page: Page,
  view: string,
  surfaces: ReadonlyArray<string>,
): Promise<void> => {
  for (const viewport of [DESKTOP, PHONE]) {
    await page.setViewportSize(viewport);
    await openDetails(page);
    await waitForAnimations(page);
    const name = `${view} ${viewport.width}px`;
    const shown = new Set(await boldWords(page));
    checkNone(
      `${name}: ${surfaces.length} surfaces show their bold words`,
      surfaces.filter((surface) => !shown.has(surface)),
    );
    checkNone(`${name}: no marks`, await findMarks(page));
    checkNone(`${name}: nothing active`, await findActiveContent(page));
    checkNone(`${name}: no block in a line`, await findBlocksInLines(page));
    checkNone(`${name}: no clipped text`, await findClippedText(page));
    checkNone(`${name}: no sideways scroll`, await findSidewaysScroll(page));
    await page.screenshot({ path: `${outDir}/markdown-${view}-${viewport.width}.png` });
  }
  await page.setViewportSize(DESKTOP);
  await page.waitForTimeout(SETTLE_MS);
};
