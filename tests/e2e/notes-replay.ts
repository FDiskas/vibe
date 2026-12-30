/** Replays the logged sequence of the idea "Notes": check, resolve, describe, check again. */
import type { Page } from "playwright";
import { check, createCamera, newDevice } from "./harness";
import {
  addQuestionByHand,
  chooseAction,
  configureProvider,
  createIdeaNamed,
  decideByHand,
  decideMetaByHand,
  openIdea,
  openInternals,
  openStep,
} from "./page-actions";
import { runWithStack, type Stack } from "./stack";
import { openTab, option, primary, step } from "./wizard-actions";

const DESCRIPTION = "Paprasti užrašai telefone.";
const SYNC_TITLE = "Kaip sinchronizuoti?";
const SYNC = "Užrašai sinchronizuojami per serverį.";
const PRIVACY = "Užrašai niekada nepalieka įrenginio.";
const STATUS_TITLE = "Kokia dabartinė sprendimų būsena?";
const STORAGE = "Užrašai saugomi naršyklės IndexedDB duomenų bazėje.";
const REWORDED = "Visi užrašai lieka tik telefone, serverio nėra.";
const CHECK = "Tikrinti prieštaravimus";
const CONFLICT = { statementA: SYNC, labelA: "Q1", statementB: PRIVACY, labelB: "Q2" };
const capture = await createCamera();

const conflictStep = (page: Page) => step(page, "conflict:");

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
/** The wizard shows a contradiction before anything else, so its step tells if there is one. */
const hasNoConflict = async (page: Page): Promise<boolean> => {
  await openTab(page, "Žingsnis");
  await step(page).waitFor();
  return (await conflictStep(page).count()) === 0;
};

const setUp = async (page: Page, { url, ai }: Stack): Promise<void> => {
  await configureProvider(page, { url, aiUrl: ai.url, model: "fake-model" });
  await page.goto(url);
  await createIdeaNamed(page, "Notes", DESCRIPTION);
  await openIdea(page, "Notes");
  for (const [title, decision] of [
    [SYNC_TITLE, SYNC],
    ["Kur saugomi užrašai?", PRIVACY],
  ] as const) {
    await addQuestionByHand(page, title);
    await decideByHand(page, title, decision);
  }
  await addQuestionByHand(page, STATUS_TITLE);
  await decideMetaByHand(page, STATUS_TITLE, STORAGE);
};

const resolveConflict = async (page: Page, stack: Stack): Promise<void> => {
  await runCheck(page, [CONFLICT], stack);
  await openTab(page, "Žingsnis");
  await conflictStep(page).waitFor();
  check(
    "the raw input is exactly the decision texts with their labels",
    checksOf(stack).at(-1)?.user === `[Q1] ${SYNC}\n\n[Q2] ${PRIVACY}`,
    checksOf(stack).at(-1)?.user,
  );
  await option(page, PRIVACY).click();
  await conflictStep(page).waitFor({ state: "detached" });
  await runCheck(page, [], stack);
  check("the resolved decisions hold no contradiction", await hasNoConflict(page));
};

const describeIdea = async (page: Page, { ai }: Stack, text: string): Promise<void> => {
  ai.nextAnswer = JSON.stringify({ description: text });
  await openTab(page, "Žingsnis");
  await page
    .getByRole("button", { name: /^(Paruošti aprašymą|Parašyti iš naujo)/ })
    .first()
    .click();
  await page.getByRole("heading", { name: "Ar aprašymas tikslus?" }).waitFor();
  await page.getByRole("button", { name: "Patvirtinti" }).click();
  await step(page, "analysis").waitFor();
};

const checkAgain = async (page: Page, stack: Stack): Promise<void> => {
  const sent = checksOf(stack).length;
  for (const text of [`## Užrašai\n\n${PRIVACY}`, REWORDED]) {
    if (await step(page, "analysis").count()) await openStep(page, "Aprašymas");
    await describeIdea(page, stack, text);
    // As in the log, the model would now cite the new wording.
    await runCheck(page, [{ ...CONFLICT, statementA: text }], stack);
    await openTab(page, "Žingsnis");
  }
  check("a new description starts no model", checksOf(stack).length === sent);
  check(
    "a confirmed description never stands next to a contradiction",
    (await hasNoConflict(page)) && (await step(page, "analysis").isVisible()),
  );
  await capture(page, "notes-confirmed");
};

const checkWording = async (page: Page, { ai }: Stack): Promise<void> => {
  const drift = { label: "Q1", description: REWORDED, note: "Aprašymas mini telefoną." };
  ai.nextAnswer = JSON.stringify({ differences: [drift] });
  await chooseAction(page, "Tikrinti aprašymo formuluotes");
  await page.getByText("Tai ne prieštaravimai.").waitFor();
  check(
    "the wording check reports drift",
    await page.getByText("Aprašymas mini telefoną.").isVisible(),
  );
  await capture(page, "wording-drift");
  check("a drift is no contradiction", await hasNoConflict(page));
};

const reviewMismatch = async (page: Page, stack: Stack): Promise<void> => {
  await openTab(page, "Visa idėja");
  const question = page.locator('[data-question-role="mismatched"]');
  await question.getByText(STATUS_TITLE).waitFor();
  check(
    "a decision that does not answer its question is flagged and never sent",
    (await question.getByRole("button", { name: "Atšaukti šį klausimą" }).isVisible()) &&
      stack.ai.requests.every(({ user }) => !user.includes(STORAGE)),
  );
  await question.scrollIntoViewIfNeeded();
  await capture(page, "mismatched-decision");
  await question.getByRole("button", { name: "Sprendimas teisingas" }).click();
  await openTab(page, "Žingsnis");
  await page.getByRole("heading", { name: "Aprašymas paseno" }).waitFor();
  check(
    "the confirmed decision makes the description out of date, and the fix is the main button",
    (await primary(page).innerText()).startsWith("Atnaujinti aprašymą"),
  );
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
  await page.getByRole("heading", { name: "Amber abejoja" }).waitFor();
  check("an unsure finding is no contradiction", await hasNoConflict(page));
  await chooseAction(page, "Eksportuoti");
  await step(page, "export").waitFor();
  check(
    "an unsure finding does not warn at the export",
    (await page.getByText("Neišspręstas prieštaravimas").count()) === 0,
  );
  await openInternals(page, stack.url, "Darbų žurnalas");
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
