/** Walks one idea through the whole wizard, mostly with the keyboard, and takes its pictures. */
import type { Page } from "playwright";
import { createImage } from "./create-image";
import { FREE_MODEL, optionsFor } from "./fake-ai";
import { check, createCamera, newDevice } from "./harness";
import { configureProvider, openAdvancedSettings } from "./page-actions";
import { runWithStack, type Stack } from "./stack";
import {
  describeIdea,
  openTab,
  option,
  primary,
  startIdea,
  step,
  waitForQuestion,
} from "./wizard-actions";

const THOUGHT = "Klientai rezervuoja laiką internetu.";
const [FIRST, SECOND, THIRD] = [
  "Kas gali rezervuoti laiką?",
  "Kiek laiko galioja rezervacija?",
  "Kaip pranešti apie pakeistą laiką?",
];
const CONFLICT = {
  statementA: optionsFor(FIRST!).options[0]!.decision,
  labelA: "Q1",
  statementB: optionsFor(SECOND!).options[1]!.decision,
  labelB: "Q2",
  topic: "Kas gali naudotis rezervacija",
  recommended: "A",
  recommendedReason: "Registracija jau pasirinkta",
};
const RECOMMENDATION = [
  {
    area: "stack",
    choice: "React 19",
    alternatives: [{ name: "Svelte 5", tradeOff: "Mažiau kodo, bet mažesnė ekosistema" }],
    tradeOff: "Didelė ekosistema, bet daugiau kodo",
    sources: [],
  },
  {
    area: "hosting",
    choice: "Fly.io",
    alternatives: [{ name: "Hetzner", tradeOff: "Pigiau, bet daugiau priežiūros" }],
    tradeOff: "Paprastas diegimas, bet brangiau augant",
    sources: [],
  },
];

const SAVE_MS = 500;
const capture = await createCamera();

const createIdea = async (page: Page, { url, browser }: Stack): Promise<void> => {
  await page.goto(url);
  await describeIdea(page, THOUGHT);
  const fields = await page.getByRole("dialog").getByRole("textbox").count();
  check("a new idea has one field", fields === 1, fields);
  await page.locator('[role=dialog] input[type="file"]').setInputFiles({
    name: "eskizas.png",
    mimeType: "image/png",
    buffer: await createImage(browser, 800, 500),
  });
  await page.getByRole("dialog").getByRole("img").first().waitFor();
  await capture(page, "wizard-01-new-idea");
  await page.getByRole("button", { name: "Pradėti" }).click();
  await waitForQuestion(page, FIRST!);
  check("two clicks and one field lead to the first question", true);
  await page.getByRole("heading", { name: "Laiko rezervacija" }).waitFor();
  check("Amber gives the idea its title", true);
};

const answerWithKeyboard = async (page: Page, { ai }: Stack): Promise<void> => {
  const checked = page.locator("[data-choice-cards] input:checked");
  const isRecommended = await option(page, "Tik nariai").getByText("Rekomenduojama").isVisible();
  check(
    "the recommended option is marked and selected",
    isRecommended && (await option(page, "Tik nariai").locator("input").isChecked()),
  );
  const progress = await page.locator("[data-wizard-progress]").innerText();
  check("the progress has no invented total", progress === "Klausimas 1", progress);
  const buttons = await page.locator("[data-primary-action] button").count();
  check("the step has one primary button", buttons === 1, buttons);
  await capture(page, "wizard-02-question");
  await page.keyboard.press("ArrowDown");
  check("an arrow key moves the choice", (await checked.getAttribute("value")) === "option-1");
  await page.keyboard.press("1");
  check("a number key selects", (await checked.getAttribute("value")) === "option-0");
  // The next question must be ready before the answer, so the user never waits.
  await page.waitForTimeout(3 * ai.delayMs);
  const start = Date.now();
  await page.keyboard.press("Enter");
  await waitForQuestion(page, SECOND!);
  check("Enter records the answer and shows the next question", true, `${Date.now() - start} ms`);
};

const postponeAndResume = async (page: Page, { url }: Stack): Promise<void> => {
  await page.getByRole("button", { name: "Praleisti" }).click();
  await waitForQuestion(page, THIRD!);
  check("a skipped question makes place for the next one", true);
  await page.getByRole("button", { name: "Atgal" }).click();
  await waitForQuestion(page, FIRST!);
  check("Atgal returns to the previous step", true);
  await page.goto(url);
  await page.getByRole("link", { name: "Laiko rezervacija" }).first().click();
  await waitForQuestion(page, FIRST!);
  check("a reopened idea resumes the exact step", true);
  await page.getByRole("button", { name: "Žingsniai" }).click();
  await page.getByRole("list", { name: "Žingsniai" }).getByText(THIRD!).click();
  await waitForQuestion(page, THIRD!);
  check("the step list jumps to a step", true);
  await option(page, "Kitaip").click();
  await page.getByLabel("Jūsų atsakymas").fill("Žinute ir laišku.");
  await page.keyboard.press("Control+Enter");
  await waitForQuestion(page, SECOND!);
  check("the postponed question comes back before Paruošta", true);
};

const settleConflict = async (page: Page, { ai }: Stack): Promise<void> => {
  ai.plantConflict = true;
  await option(page, "Visi lankytojai").click();
  await page.keyboard.press("Enter");
  await step(page, "conflict:").waitFor();
  ai.plantConflict = false;
  await page.getByRole("button", { name: /Būsena: Paruošta/ }).waitFor();
  check("an answered idea moves to Paruošta by itself", true);
  const title = await page.locator("#wizard-step-title").innerText();
  check("the contradiction names its topic", title === CONFLICT.topic, title);
  const cards = await page
    .locator("[data-choice-cards] label")
    .evaluateAll((all) => all.slice(0, 2).map((card) => card.getBoundingClientRect().toJSON()));
  const [a, b] = cards;
  check(
    "A and B stand side by side and start at the same pixel",
    a.top === b.top && a.width === b.width && a.right < b.left,
    `top ${a.top}/${b.top}, width ${a.width}/${b.width}, gap ${b.left - a.right}`,
  );
  await capture(page, "wizard-03-contradiction");
  await page.keyboard.press("2");
  await page.keyboard.press("1");
  await page.keyboard.press("Enter");
  await step(page, "description").waitFor();
  check("the keyboard settles a contradiction and goes on", true);
};

const confirmDescription = async (page: Page, { ai }: Stack): Promise<void> => {
  await page.getByRole("button", { name: "Patvirtinti" }).waitFor();
  check("the description writes itself when the questions end", true);
  await capture(page, "wizard-04-description");
  await page.getByRole("button", { name: "Patvirtinti" }).click();
  await step(page, "analysis").waitFor();
  check("a confirmed description leads to the analysis", true);

  // A changed answer makes the description stale, and the step itself offers the new one.
  ai.description = "## Rezervacija\n\nRezervuoja visi lankytojai. Rezervacija galioja 45 minutes.";
  await page.getByRole("button", { name: "Žingsniai" }).click();
  await page.getByRole("list", { name: "Žingsniai" }).getByText(THIRD!).click();
  await waitForQuestion(page, THIRD!);
  await option(page, "Tik nariai").click();
  const impact = await page.locator("[data-impact]").innerText();
  check("a changed answer first tells what becomes stale", impact.includes("aprašymas"), impact);
  await capture(page, "wizard-05-changed-answer");
  await page.getByRole("button", { name: "Pakeisti sprendimą" }).click();
  await page.getByText("Sprendimas pakeistas").waitFor();
  const undo = await page.getByRole("button", { name: "Atšaukti" }).count();
  check("the change can be taken back", undo > 0);
  await step(page, "description").waitFor();
  await page.getByRole("tab", { name: "Pakeitimai" }).click();
  await page.locator("ins, del").first().waitFor();
  check("the new description shows each changed word", true);
  await capture(page, "wizard-06-description-diff");
  await page.getByRole("button", { name: "Patvirtinti" }).click();
};

const reviewAnalysis = async (page: Page, { ai }: Stack): Promise<void> => {
  ai.recommendation = RECOMMENDATION;
  await step(page, "analysis").waitFor();
  await primary(page).click();
  await page.locator("[data-technology-area]").nth(1).waitFor();
  const stack = page.locator('[data-technology-area="stack"]');
  await stack.locator("input").first().focus();
  await page.keyboard.press("ArrowDown");
  check(
    "the keyboard picks another technology",
    await stack.locator("label", { hasText: "Svelte 5" }).locator("input").isChecked(),
  );
  await openTab(page, "Visa idėja");
  await openTab(page, "Žingsnis");
  check(
    "another tab does not lose the choice",
    await stack.locator("label", { hasText: "Svelte 5" }).locator("input").isChecked(),
  );
  await capture(page, "wizard-07-analysis", stack);
  await page.getByRole("button", { name: "Priimti visas (2)" }).click();
  await step(page, "export").waitFor();
  check("accepting the technologies leads to the export", true);
};

const exportTask = async (page: Page): Promise<void> => {
  const preview = await page.getByTestId("export-preview").innerText();
  check(
    "the export holds the chosen technology, not the recommended one",
    preview.includes("Svelte 5") && preview.includes("Fly.io") && !preview.includes("React 19"),
  );
  await capture(page, "wizard-08-export");
  await page.getByRole("button", { name: /Kopijuoti/ }).click();
  const copied = await page.evaluate(() => navigator.clipboard.readText());
  check("the copied task is Markdown", copied.startsWith("# ") && copied.includes("45 minutes"));
  await primary(page).click();
  await step(page, "build").waitFor();
};

const finish = async (page: Page): Promise<void> => {
  await page.getByLabel("Produkto adresas").fill("example.com/rezervacija");
  await page.keyboard.press("Enter");
  await page.getByText("Įgyvendinama", { exact: true }).first().waitFor();
  check("a saved link marks the idea as Įgyvendinama", true);
  await capture(page, "wizard-09-build");
  await page.getByRole("button", { name: "Įrašyti patikros rezultatą" }).click();
  const dialog = page.getByRole("dialog").last();
  await dialog.getByRole("textbox").fill("- [x] Rezervacija veikia\n- [ ] Laiškas neišsiunčiamas");
  await dialog.getByRole("checkbox").nth(1).waitFor();
  check("a pasted list shows its items before anything is saved", true);
  await capture(page, "wizard-10-import");
  await dialog.getByRole("button", { name: "Įrašyti punktus (2)" }).click();
  await page.locator("[data-item-status]").nth(1).waitFor();
  await page
    .locator('[data-item-status="waiting"]')
    .getByRole("radio", { name: "Padaryta" })
    .click();
  await page.getByRole("button", { name: "Užbaigti idėją" }).click();
  await step(page, "done").waitFor();
  const mark = await page.getByText("Įgyvendinama", { exact: true }).count();
  check("Baigta never stands beside Įgyvendinama", mark === 0, mark);
  await capture(page, "wizard-11-done");
};

const readBoard = async (page: Page, { url }: Stack): Promise<void> => {
  await page.goto(url);
  await startIdea(page, "Kalendorius šeimai.");
  await page.goto(url);
  const line = await page.locator("[data-waiting-line]").innerText();
  check("the board tells how many ideas wait and which is next", line.includes("1 idėja"), line);
  await capture(page, "wizard-12-board");
};

/** The scripted provider then refuses the same schemas as OpenAI does. */
const enforceSchemas = async (page: Page): Promise<void> => {
  await openAdvancedSettings(page);
  await page.getByRole("switch", { name: "Struktūruoti atsakymai" }).click();
  await page.waitForTimeout(SAVE_MS);
};

await runWithStack({ name: "wizard", portOffset: 30, hasRelay: false }, async (stack) => {
  const { url, ai, browser } = stack;
  ai.questionTitles = [FIRST!, SECOND!, THIRD!];
  ai.conflict = CONFLICT;
  const { page } = await newDevice(browser, "wizard");
  await configureProvider(page, { url, aiUrl: ai.url, model: FREE_MODEL });
  await enforceSchemas(page);
  await createIdea(page, stack);
  await answerWithKeyboard(page, stack);
  await postponeAndResume(page, stack);
  await settleConflict(page, stack);
  await confirmDescription(page, stack);
  await reviewAnalysis(page, stack);
  await exportTask(page);
  await finish(page);
  await readBoard(page, stack);
  const tasks = new Set(ai.requests.filter(({ hasSchema }) => hasSchema).map(({ task }) => task));
  check(
    "the provider accepts the schema of each step",
    ["consistency_check", "precise_description", "feasibility_analysis"].every((task) =>
      tasks.has(task),
    ) && ai.requests.every(({ hasSchema }) => hasSchema),
    [...tasks].join(", "),
  );
});
