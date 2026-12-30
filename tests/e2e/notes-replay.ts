/** Replays the logged sequence of the idea "Notes": check, resolve, describe, check again. */
import type { Page } from "playwright";
import { check, createCamera, newDevice } from "./harness";
import {
  addQuestionByHand,
  button,
  chooseAction,
  configureProvider,
  createIdeaNamed,
  decideByHand,
  openFold,
  setStatus,
} from "./page-actions";
import { runWithStack, type Stack } from "./stack";

const DESCRIPTION = "Paprasti užrašai telefone.";
const SYNC_TITLE = "Kaip sinchronizuoti?";
const SYNC = "Užrašai sinchronizuojami per serverį.";
const PRIVACY = "Užrašai niekada nepalieka įrenginio.";
const STATUS_TITLE = "Kokia dabartinė sprendimų būsena?";
const STORAGE = "Užrašai saugomi naršyklės IndexedDB duomenų bazėje.";
const REWORDED = "Visi užrašai lieka tik telefone, serverio nėra.";
const CHECK = "Tikrinti prieštaravimus";
const PREPARE = "Paruošti tikslų aprašymą";
const CONFLICT = { statementA: SYNC, labelA: "Q1", statementB: PRIVACY, labelB: "Q2" };
const capture = await createCamera();

const mark = (page: Page) => page.getByRole("button", { name: /^\d+ prieštaravim/ });
const dialog = (page: Page) => page.getByRole("dialog", { name: "Prieštaravimai" });
const state = (page: Page, name: string) => page.locator(`[data-description-state="${name}"]`);

/** Runs one check to its end. The scripted answer waits only for a request that really goes out. */
const runCheck = async (page: Page, conflicts: object[], { ai }: Stack): Promise<void> => {
  ai.nextAnswer = JSON.stringify({ conflicts, affectedLabels: [], confidence: 0.9 });
  await chooseAction(page, CHECK);
  await page
    .getByText(/Prieštaravimų patikra baigta/)
    .last()
    .waitFor();
  await page.waitForTimeout(ai.delayMs * 2);
  ai.nextAnswer = undefined;
};
const checksOf = ({ ai }: Stack) => ai.requests.filter(({ task }) => task === "consistency_check");

const setUp = async (page: Page, { url, ai }: Stack): Promise<void> => {
  await configureProvider(page, { url, aiUrl: ai.url, model: "fake-model" });
  await page.goto(url);
  await createIdeaNamed(page, "Notes", DESCRIPTION);
  await page.getByRole("link", { name: "Notes" }).click();
  for (const [title, decision] of [
    [SYNC_TITLE, SYNC],
    ["Kur saugomi užrašai?", PRIVACY],
    [STATUS_TITLE, STORAGE],
  ] as const) {
    await addQuestionByHand(page, title);
    await decideByHand(page, title, decision);
  }
};

const resolveConflict = async (page: Page, stack: Stack): Promise<void> => {
  await runCheck(page, [CONFLICT], stack);
  await mark(page).waitFor();
  check(
    "the raw input is exactly the decision texts with their labels",
    checksOf(stack).at(-1)?.user === `[Q1] ${SYNC}\n\n[Q2] ${PRIVACY}`,
    checksOf(stack).at(-1)?.user,
  );
  await mark(page).click();
  await page.getByRole("button", { name: "Teisingas šis" }).nth(1).click();
  await mark(page).waitFor({ state: "detached" });
  await page.keyboard.press("Escape");
  await dialog(page).waitFor({ state: "detached" });
  await runCheck(page, [], stack);
  check("the resolved decisions hold no contradiction", (await mark(page).count()) === 0);
};

const describeIdea = async (page: Page, { ai }: Stack, text: string): Promise<void> => {
  ai.nextAnswer = JSON.stringify({ description: text });
  await chooseAction(page, PREPARE);
  await page.getByText("Paruoštas tikslus aprašymas").waitFor();
  await button(page, "Patvirtinti").click();
  await state(page, "confirmed").waitFor();
};

const checkAgain = async (page: Page, stack: Stack): Promise<void> => {
  await setStatus(page, "Paruošta");
  await state(page, "unprepared").waitFor();
  const sent = checksOf(stack).length;
  for (const text of [`## Užrašai\n\n${PRIVACY}`, REWORDED]) {
    await describeIdea(page, stack, text);
    // As in the log, the model would now cite the new wording.
    await runCheck(page, [{ ...CONFLICT, statementA: text }], stack);
  }
  await page.getByText("Modelis nekviestas").waitFor();
  check("a new description starts no model", checksOf(stack).length === sent);
  check(
    "a confirmed description never stands next to a contradiction",
    (await mark(page).count()) === 0 &&
      (await page.locator("[data-description-state]").count()) === 1 &&
      (await state(page, "confirmed").isVisible()),
  );
  await capture(page, "notes-confirmed");
};

const checkWording = async (page: Page, { ai }: Stack): Promise<void> => {
  const drift = { label: "Q1", description: REWORDED, note: "Aprašymas mini telefoną." };
  ai.nextAnswer = JSON.stringify({ differences: [drift] });
  await chooseAction(page, "Tikrinti aprašymo formuluotes");
  await page.getByText("Tai ne prieštaravimai.").waitFor();
  check(
    "the wording check reports drift and no contradiction",
    (await page.getByText("Aprašymas mini telefoną.").isVisible()) &&
      (await mark(page).count()) === 0,
  );
  await capture(page, "wording-drift");
};

const reviewMismatch = async (page: Page, stack: Stack): Promise<void> => {
  const question = page.locator("[data-question-status]").filter({ hasText: STATUS_TITLE });
  await question.getByText("Neatsako į klausimą").waitFor();
  check(
    "a decision that does not answer its question is flagged and never sent",
    (await question.getByRole("button", { name: "Atšaukti šį klausimą" }).isVisible()) &&
      stack.ai.requests.every(({ user }) => !user.includes(STORAGE)),
  );
  await question.scrollIntoViewIfNeeded();
  await capture(page, "mismatched-decision");
  await question.getByRole("button", { name: "Sprendimas teisingas" }).click();
  await state(page, "outdated").waitFor();
  check("the confirmed decision makes the description out of date", true);
};

const verifyUnsure = async (page: Page, stack: Stack): Promise<void> => {
  const unsure = {
    statementA: PRIVACY,
    labelA: "Q1",
    statementB: STORAGE,
    labelB: "Q3",
    confidence: 0.3,
  };
  await runCheck(page, [unsure], stack);
  check("a confirmed decision reaches the check", checksOf(stack).at(-1)!.user.includes(STORAGE));
  check("an unsure finding is no contradiction", (await mark(page).count()) === 0);
  await page.getByText("patikrinti patiems: 1").first().waitFor();
  await button(page, "Eksportuoti").click();
  const exportDialog = page.getByRole("dialog", { name: "Eksportas" });
  await exportDialog.waitFor();
  check(
    "an unsure finding does not warn at the export",
    (await exportDialog.getByText("Neišspręstas prieštaravimas").count()) === 0,
  );
  await page.keyboard.press("Escape");
  await exportDialog.waitFor({ state: "detached" });
  await openFold(page, "DI darbų žurnalas");
  await page
    .getByText(/Sprendimų rinkinio versija: \S{8}/)
    .first()
    .waitFor();
  check("the job log names the version of the decisions", true);
  await capture(page, "notes-job-log");
};

await runWithStack({ name: "notes", portOffset: 22, hasRelay: false }, async (stack) => {
  const { page } = await newDevice(stack.browser, "notes");
  await setUp(page, stack);
  await resolveConflict(page, stack);
  await checkAgain(page, stack);
  await checkWording(page, stack);
  await reviewMismatch(page, stack);
  await verifyUnsure(page, stack);
});
