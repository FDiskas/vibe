/** Proves that a settled contradiction stays settled, and that equal checks ask a model once. */
import type { Page } from "playwright";
import { readDebugEntries } from "./debug-entries";
import { installFakeLocal, type FakeLocal } from "./fake-local";
import { check, createCamera, newDevice } from "./harness";
import {
  addQuestionByHand,
  button,
  chooseAction,
  chooseActionOnTier,
  configureProvider,
  createIdeaNamed,
  decideByHand,
  openFold,
} from "./page-actions";
import { runWithStack, type Stack } from "./stack";

const META_TITLE = "Kokie sprendimai jau priimti?";
const NOTHING_DECIDED = "No decisions have been made yet.";
const SYNC_TITLE = "Kaip sinchronizuoti?";
const SYNC = "Užrašai sinchronizuojami per serverį.";
const PRIVACY = "Užrašai niekada nepalieka įrenginio.";
const CONFLICT = { statementA: SYNC, labelA: "Q1", statementB: PRIVACY, labelB: "Q2" };
const REAL_CONFLICT = JSON.stringify({ conflicts: [CONFLICT], affectedLabels: ["Q9"] });
const CHECK = "Tikrinti prieštaravimus";
const LOCAL_CHECK_MARKER = "affectedLabels";
const SETTLE_MS = 800;
const capture = await createCamera();

/** The count in the header of the idea. It exists only while a contradiction is open. */
const mark = (page: Page) => page.getByRole("button", { name: /^\d+ prieštaravim/ });
const dialog = (page: Page) => page.getByRole("dialog", { name: "Prieštaravimai" });
const history = (page: Page) => page.locator("summary", { hasText: "Išspręsti ir atmesti" });

const openConflicts = async (page: Page): Promise<void> => {
  await mark(page).click();
  await dialog(page).getByText("Teiginiai prieštarauja vienas kitam").waitFor();
};
const closeConflicts = async (page: Page): Promise<void> => {
  await page.keyboard.press("Escape");
  await dialog(page).waitFor({ state: "detached" });
};
const undoFromHistory = async (page: Page): Promise<void> => {
  await openFold(page, "Vidinis kontekstas");
  await history(page).click();
  await button(page, "Grąžinti").click();
  await mark(page).waitFor();
};

const setUp = async (page: Page, { url, ai }: Stack): Promise<void> => {
  await page.goto(url);
  await configureProvider(page, { url, aiUrl: ai.url, model: "fake-model" });
  await page.goto(url);
  await createIdeaNamed(page, "Notes", "Paprasti užrašai.");
  await page.getByRole("link", { name: "Notes" }).click();
  await addQuestionByHand(page, "Ar reikia paieškos?");
  for (const [title, decision] of [
    [META_TITLE, NOTHING_DECIDED],
    [SYNC_TITLE, SYNC],
    ["Kur saugomi užrašai?", PRIVACY],
  ] as const) {
    await addQuestionByHand(page, title);
    await decideByHand(page, title, decision);
  }
};

const runCheck = async (page: Page, answer: string, { ai }: Stack): Promise<void> => {
  ai.nextAnswer = answer;
  await chooseAction(page, CHECK);
  await page.waitForTimeout(SETTLE_MS);
  ai.nextAnswer = undefined;
};

const excludeMeta = async (page: Page, stack: Stack): Promise<void> => {
  const meta = page.locator("[data-question-status]").filter({ hasText: META_TITLE });
  await meta.getByText("Meta", { exact: true }).waitFor();
  check(
    "only the meta question is marked and has a cancel action",
    (await page.getByRole("button", { name: "Atšaukti šį klausimą" }).count()) === 1,
  );
  await capture(page, "meta-question");
  check("without a contradiction the idea does not mention any", (await mark(page).count()) === 0);
  await runCheck(page, REAL_CONFLICT, stack);
  await mark(page).waitFor();
  const decisionMark = page.getByRole("button", { name: "Prieštarauja", exact: true });
  check(
    "the header counts the contradiction and both decisions carry a mark",
    (await mark(page).innerText()).trim() === "1 prieštaravimas" &&
      (await decisionMark.count()) === 2,
  );
  await capture(page, "conflict-marks");
  await decisionMark.first().click();
  await dialog(page).getByText(PRIVACY).first().waitFor();
  await capture(page, "conflict-dialog");
  await closeConflicts(page);
  check(
    "a mark opens the details, and Esc returns the focus to it",
    await decisionMark.first().evaluate((element) => element === document.activeElement),
  );
  const sent = stack.ai.requests.at(-1)?.user ?? "";
  check(
    "the check gets no meta decision",
    !sent.includes(NOTHING_DECIDED) && sent.includes(SYNC) && sent.includes(PRIVACY),
  );
  const [entry] = await readDebugEntries(page);
  check(
    "a stray label is dropped and logged",
    entry?.dropped?.join() === "stray label: Q9",
    entry?.dropped,
  );
};

const dismissAndRepeat = async (page: Page, stack: Stack): Promise<void> => {
  await openConflicts(page);
  await button(page, "Tai ne prieštaravimas").click();
  await mark(page).waitFor({ state: "detached" });
  await closeConflicts(page);
  const sent = stack.ai.requests.length;
  for (let run = 2; run <= 4; run += 1) await runCheck(page, REAL_CONFLICT, stack);
  await page.getByText("Modelis nekviestas").waitFor();
  check("four equal checks send one request", stack.ai.requests.length === sent);
  check("the dismissed warning stays away", (await mark(page).count()) === 0);
  await openFold(page, "DI darbų žurnalas");
  const cached = page
    .locator("li", { hasText: "Atsako laikas" })
    .filter({ hasText: "Iš talpyklos" });
  check("the job log marks the three cached checks", (await cached.count()) === 3);
  await capture(page, "cached-checks");

  await decideByHand(page, "Ar reikia paieškos?", "Paieška pagal žodį.");
  await runCheck(page, REAL_CONFLICT.replaceAll("Q2", "Q3").replaceAll("Q1", "Q2"), stack);
  check(
    "after a new decision the model runs, and knows the dismissed pair",
    stack.ai.requests.length === sent + 1 &&
      Boolean(stack.ai.requests.at(-1)?.user.includes("Settled pairs: Q")),
  );
  check("the reported pair does not come back", (await mark(page).count()) === 0);
};

const resolveAndUndo = async (page: Page, stack: Stack): Promise<void> => {
  await undoFromHistory(page);
  check("an undo opens a dismissed pair again", true);

  await openConflicts(page);
  await page.getByRole("button", { name: "Teisingas šis" }).nth(1).click();
  await mark(page).waitFor({ state: "detached" });
  await capture(page, "conflict-resolved");
  await closeConflicts(page);
  const syncDecision = async (): Promise<string> => {
    const question = page.locator("[data-question-status]").filter({ hasText: SYNC_TITLE });
    const row = question.getByRole("button", { name: SYNC_TITLE });
    if ((await row.getAttribute("aria-expanded")) === "false") await row.click();
    await question.getByText("Sprendimas", { exact: true }).first().waitFor();
    return question.innerText();
  };
  check("the losing decision takes the chosen text", (await syncDecision()).includes(PRIVACY));

  await runCheck(page, REAL_CONFLICT.replaceAll("Q2", "Q3").replaceAll("Q1", "Q2"), stack);
  check("a resolved pair does not come back", (await mark(page).count()) === 0);

  await undoFromHistory(page);
  check("an undo gives the losing decision back", (await syncDecision()).includes(SYNC));
};

const cancelMeta = async (page: Page): Promise<void> => {
  await button(page, "Atšaukti šį klausimą").click();
  const cancelled = page.locator('[data-question-status="cancelled"]');
  await cancelled.filter({ hasText: META_TITLE }).waitFor({ state: "attached" });
  check("one press cancels the meta question", true);
};

const stopLocalLoop = async (page: Page, stack: Stack, local: FakeLocal): Promise<void> => {
  // The app keeps the result for the present decisions, so only a new one starts a model.
  await addQuestionByHand(page, "Ar reikia žymų?");
  await decideByHand(page, "Ar reikia žymų?", "Žymas rašo naudotojas.");
  const localChecks = () => local.calls.filter(({ system }) => system.includes(LOCAL_CHECK_MARKER));
  const sent = stack.ai.requests.length;
  local.answer = () => ({
    conflicts: [{ ...CONFLICT, statementB: SYNC }],
    affectedLabels: [],
    confidence: 0,
  });
  const alert = page.getByRole("alert").filter({ hasText: "Nuoseklumo patikra: nepavyko" });
  await chooseActionOnTier(page, CHECK, "Lokalus");
  await alert.getByText("same text").waitFor();
  check("a self-conflict stops after one local call", localChecks().length === 1);

  await chooseActionOnTier(page, CHECK, "Lokalus");
  await alert.getByText("dar kartą nekviestas").waitFor();
  const logged = (await readDebugEntries(page)).filter(
    ({ jobKind, tier }) => jobKind === "consistency" && tier === "local",
  );
  check(
    "the same input is not sent to the local model again",
    localChecks().length === 1 && logged.length === 1,
    `${localChecks().length} calls, ${logged.length} entries`,
  );
  check(
    "only the escalation is left, and it waits for a click",
    (await alert.getByRole("button", { name: /Eskaluoti/ }).isVisible()) &&
      (await alert.getByRole("button", { name: "Bandyti dar kartą lokaliai" }).count()) === 0 &&
      stack.ai.requests.length === sent,
  );
  await capture(page, "repeated-local-failure");
};

const options = { name: "contradictions", portOffset: 12, hasRelay: false };
await runWithStack(options, async (stack) => {
  const { context, page } = await newDevice(stack.browser, "contradictions");
  const local = await installFakeLocal(context);
  await setUp(page, stack);
  await excludeMeta(page, stack);
  await dismissAndRepeat(page, stack);
  await resolveAndUndo(page, stack);
  await cancelMeta(page);
  await stopLocalLoop(page, stack, local);
});
