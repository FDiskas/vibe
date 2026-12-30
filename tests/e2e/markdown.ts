/** Proves that Markdown is rendered on every surface, runs nothing, and leaves the stored text alone. */
import type { Page } from "playwright";
import type { Backup } from "@/features/backup/backup";
import { check, newDevice, waitForAnimations } from "./harness";
import { auditView } from "./markdown-checks";
import { idOf, LINK, seed, TITLES, type IdeaName } from "./markdown-seed";
import { button, openInternals } from "./page-actions";
import { runWithStack } from "./stack";
import { openTab, option, step } from "./wizard-actions";

const documentOf = (surface: string): string[] => [surface, `${surface}-h`, `${surface}-li`];

const openSeeded = async (page: Page, url: string, name: IdeaName): Promise<void> => {
  await page.goto(`${url}/idea/${idOf<string>(name)}`);
  await step(page).waitFor();
};

const openWholeIdea = async (page: Page): Promise<void> => {
  await openTab(page, "Visa idėja");
  await page.locator('[data-fold="actions"]').waitFor();
};

const importSeed = async (page: Page, url: string): Promise<void> => {
  await page.goto(`${url}/settings/data`);
  await page.locator('input[accept*="json"]').setInputFiles({
    name: "kopija.json",
    mimeType: "application/json",
    buffer: Buffer.from(JSON.stringify(seed)),
  });
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("button", { name: "Atkurti" }).waitFor();
  const invalid = await dialog.locator("tbody tr td:last-child").allInnerTexts();
  check(
    "every seeded row is valid",
    invalid.every((count) => count === "0"),
    invalid.join(),
  );
  await dialog.getByRole("button", { name: "Atkurti" }).click();
  await page.getByText(/Atkurta įrašų/).waitFor();
};

const readBoard = async (page: Page, url: string): Promise<void> => {
  await page.goto(url);
  await page.getByRole("link", { name: TITLES.conflict }).first().waitFor();
  const cards = ["conflict", "question", "analysis", "description", "export", "build", "done"];
  await auditView(page, "board", []);
  const bold = await page.locator("[data-column-pager] li a strong").allInnerTexts();
  check(
    "each card shows the bold part of its title",
    cards.every((name) => bold.includes(`ryšk-${name}-title`)),
    bold.join(),
  );
  await page.goto(`${url}/archyvas`);
  await page.getByRole("link", { name: TITLES.archive }).waitFor();
  await auditView(page, "archive", ["archive-title"]);
};

/** The gaps between the left edges of the texts of a card, and between the cards of one row. */
const measureCards = (page: Page) =>
  page.locator("[data-choice-cards] label").evaluateAll((labels) =>
    labels.map((label) => {
      const { top, width, right, left } = label.getBoundingClientRect();
      const texts = [...label.querySelectorAll(".markdown-inline")];
      const edges = texts
        .filter((text) => !text.parentElement!.textContent.startsWith("Kodėl"))
        .map((text) => Math.round(text.getClientRects()[0]!.left * 10) / 10);
      const inside = texts.every((text) => text.getBoundingClientRect().right <= right);
      return { top, width, left, edges: [...new Set(edges)], inside };
    }),
  );

const readConflict = async (page: Page, url: string): Promise<void> => {
  await openSeeded(page, url, "conflict");
  await step(page, "conflict:").waitFor();
  await auditView(page, "conflict", [
    "conflict-title",
    "topic",
    "statement-a",
    "statement-b",
    "left-title",
    "right-title",
    "recommendation",
  ]);
  const cards = await measureCards(page);
  const [a, b] = cards;
  check(
    "both statements start at the same pixel and have the same width",
    a!.top === b!.top && a!.width === b!.width && a!.left < b!.left,
    `top ${a!.top}/${b!.top}, width ${a!.width}/${b!.width}`,
  );
  check(
    "the lines of each card share one left edge and stay inside",
    cards.every(({ edges, inside }) => edges.length === 1 && inside),
    cards.map(({ edges }) => edges.join("/")).join(", "),
  );
  const lines = await option(page, "Antra eilutė").locator("br").count();
  check("a line break of a statement stays", lines === 1, lines);
};

const readWholeIdea = async (page: Page): Promise<void> => {
  await openWholeIdea(page);
  await auditView(page, "whole-idea", [
    ...documentOf("conflict-description"),
    ...["left", "right"].flatMap((name) => [`${name}-title`, `${name}-decision`, `${name}-reason`]),
    ...documentOf("left-body"),
    ...documentOf("history-comment"),
    "cancelled-title",
    "cancelled-decision",
    "sprendimų būsena",
    "other-decision",
    "uncertain-a",
    "uncertain-b",
    "settled-a",
    "settled-b",
    "term",
    "definition",
  ]);
  await openTab(page, "Aptarimas");
  await auditView(page, "discussion", [
    ...documentOf("discussion-ai"),
    ...documentOf("discussion-user"),
    ...documentOf("proposal"),
  ]);
};

const readQuestion = async (page: Page, url: string): Promise<void> => {
  await openSeeded(page, url, "question");
  await auditView(page, "question", [
    "asked-title",
    ...documentOf("asked-body"),
    "option-a",
    "tradeoff-a",
    "option-b",
    "tradeoff-b",
    "option-why",
  ]);
  await openTab(page, "Aptarimas");
  await auditView(page, "question-discussion", ["asked-title", ...documentOf("question-comment")]);
};

const useLinkInCard = async (page: Page, url: string): Promise<void> => {
  await openSeeded(page, url, "question");
  const [first, second] = [option(page, "tradeoff-a"), option(page, "tradeoff-b")];
  await second.locator("strong").first().click();
  check("a press on bold text selects its card", await second.locator("input").isChecked());
  const [opened] = await Promise.all([
    page.context().waitForEvent("page"),
    first.getByRole("link", { name: "kainas" }).click(),
  ]);
  const hasOpener = await opened.evaluate(() => window.opener !== null);
  check("a link of a card opens in its own tab", opened.url() === LINK && !hasOpener, opened.url());
  await opened.close();
  check("a press on a link selects nothing", await second.locator("input").isChecked());
};

const readLaterSteps = async (page: Page, url: string): Promise<void> => {
  await openSeeded(page, url, "description");
  await auditView(page, "description-diff", []);
  await page.getByRole("tab", { name: "Naujas" }).click();
  await auditView(page, "description", [...documentOf("description-description"), "precise"]);
  await openSeeded(page, url, "analysis");
  await auditView(page, "analysis", [
    "finding-title",
    "finding",
    "blocker",
    "suggested-title",
    "sources",
    ...documentOf("finding-long"),
    ...documentOf("suggested-body"),
    "technology",
    "technology-reason",
    "alternative",
    "alternative-tradeoff",
  ]);
  await openSeeded(page, url, "build");
  await page.getByRole("button", { name: "Pataisymo užklausa" }).click();
  await auditView(page, "build", [
    "build-item-title",
    ...documentOf("item-detail"),
    ...documentOf("item-fix"),
  ]);
  await page.getByRole("button", { name: "Įrašyti patikros rezultatą" }).click();
  const dialog = page.getByRole("dialog").last();
  await dialog.getByRole("textbox").fill("- **Laiškas** neišsiunčiamas\n  Detalė **svarbi**");
  await dialog.getByRole("checkbox").first().waitFor();
  await auditView(page, "import", []);
  await openSeeded(page, url, "done");
  await auditView(page, "done", ["done-item-title"]);
};

const readExport = async (page: Page, url: string): Promise<void> => {
  await openSeeded(page, url, "export");
  await step(page, "export").waitFor();
  await auditView(page, "export", [...documentOf("export-description"), "definition"]);
  await page.getByRole("button", { name: /Kopijuoti/ }).click();
  // The clipboard of Windows has its own line ends.
  const copied = (await page.evaluate(() => navigator.clipboard.readText())).replaceAll("\r", "");
  const { title, descriptionMarkdown } = seed.tables.idea!.find(
    ({ id }) => id === idOf<string>("export"),
  )!;
  check(
    "the copy is the stored Markdown",
    copied.includes(String(title)) && copied.includes(String(descriptionMarkdown)),
  );
  await openWholeIdea(page);
  await auditView(page, "drift", ["drift-note", "drift-decision", "drift-description"]);
  // The early export of a contradicting idea quotes both statements in its warning.
  await openSeeded(page, url, "conflict");
  await openWholeIdea(page);
  await page.locator('[data-fold="actions"] > summary').click();
  await button(page, "Eksportuoti").click();
  await step(page, "export").waitFor();
  await auditView(page, "export-warnings", ["statement-a", "statement-b"]);
};

const readSettings = async (page: Page, url: string): Promise<void> => {
  await openInternals(page, url, "Žodynas");
  await auditView(page, "internals", ["term", "definition", "export-title"]);
};

/** Compares the seeded columns only, because the app keeps notes of its own beside them. */
const compareStoredText = async (page: Page, url: string): Promise<void> => {
  await page.goto(`${url}/settings/data`);
  const [download] = await Promise.all([
    page.waitForEvent("download"),
    page.getByRole("button", { name: "Atsisiųsti kopiją" }).click(),
  ]);
  const stored = (await Bun.file(await download.path()).json()) as Backup;
  const changed = Object.entries(seed.tables).flatMap(([table, rows]) =>
    rows.flatMap((row) => {
      const now = stored.tables[table as keyof Backup["tables"]]?.find(({ id }) => id === row.id);
      return Object.entries(row)
        .filter(([, value]) => typeof value === "string")
        .filter(([column, value]) => now?.[column] !== value)
        .map(([column]) => `${table}.${column}`);
    }),
  );
  check("no stored text changed", changed.length === 0, changed.join());
};

const settleWithPress = async (page: Page, url: string): Promise<void> => {
  await openSeeded(page, url, "conflict");
  await button(page, "Žingsniai").click();
  await page.getByRole("list", { name: "Žingsniai" }).getByRole("button").last().click();
  const statement = option(page, "Antra eilutė");
  await waitForAnimations(page);
  const [opened] = await Promise.all([
    page.context().waitForEvent("page"),
    statement.getByRole("link", { name: "kainas" }).click(),
  ]);
  await opened.close();
  check("a link in a statement settles nothing", await step(page, "conflict:").isVisible());
  await statement.locator("strong").first().click();
  await page.getByText("Prieštaravimas išspręstas").waitFor();
  check("a press on the statement settles it", true);
};

await runWithStack({ name: "markdown", portOffset: 33, hasRelay: false }, async (stack) => {
  const { page, context } = await newDevice(stack.browser, "markdown");
  await context.route("https://example.com/**", (route) =>
    route.fulfill({ contentType: "text/html", body: "<title>Kainos</title>" }),
  );
  await importSeed(page, stack.url);
  await readBoard(page, stack.url);
  await readConflict(page, stack.url);
  await readWholeIdea(page);
  await readQuestion(page, stack.url);
  await useLinkInCard(page, stack.url);
  await readLaterSteps(page, stack.url);
  await readExport(page, stack.url);
  await readSettings(page, stack.url);
  await compareStoredText(page, stack.url);
  await settleWithPress(page, stack.url);
});
