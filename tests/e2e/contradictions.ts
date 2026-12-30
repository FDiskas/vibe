/** Proves that a settled contradiction stays settled, and that equal checks ask a model once. */
import type { Page } from "playwright";
import { readDebugEntries } from "./debug-entries";
import { installFakeLocal, type FakeLocal } from "./fake-local";
import { check, createCamera, newDevice } from "./harness";
import {
  addQuestionByHand,
  button,
  chooseAction,
  configureProvider,
  createIdeaNamed,
  decideByHand,
  decideMetaByHand,
  openIdea,
  openInternals,
  openPart,
  setTier,
} from "./page-actions";
import { runWithStack, type Stack } from "./stack";
import { openTab, option, step } from "./wizard-actions";

const META_TITLE = "Kokie sprendimai jau priimti?";
const NOTHING_DECIDED = "No decisions have been made yet.";
const SEARCH_TITLE = "Ar reikia paieškos?";
const SYNC_TITLE = "Kaip sinchronizuoti?";
const SYNC = "Užrašai sinchronizuojami per serverį.";
const PRIVACY = "Užrašai niekada nepalieka įrenginio.";
const CONFLICT = { statementA: SYNC, labelA: "Q1", statementB: PRIVACY, labelB: "Q2" };
const REAL_CONFLICT = JSON.stringify({ conflicts: [CONFLICT], affectedLabels: ["Q9"] });
const CHECK = "Tikrinti prieštaravimus";
const PAID_RETRY = /Bandyti su stipresniu modeliu/;
const LOCAL_CHECK_MARKER = "affectedLabels";
const SETTLE_MS = 800;
const capture = await createCamera();

/** Each decision that takes part in a contradiction carries this mark. */
const marks = (page: Page) => page.getByRole("button", { name: "Prieštarauja", exact: true });
const conflictStep = (page: Page) => step(page, "conflict:");

const openConflict = async (page: Page): Promise<void> => {
  await openTab(page, "Visa idėja");
  await marks(page).first().click();
  await conflictStep(page).waitFor();
};
const waitUntilSettled = async (page: Page): Promise<void> => {
  await conflictStep(page).waitFor({ state: "detached" });
  await openTab(page, "Visa idėja");
  await marks(page).first().waitFor({ state: "detached" });
};
const undoFromHistory = async (page: Page): Promise<void> => {
  await openPart(page, "Istorija");
  await openPart(page, "Išspręsti ir atmesti");
  await button(page, "Grąžinti").click();
  await marks(page).first().waitFor();
};

const setUp = async (page: Page, { url, ai }: Stack): Promise<void> => {
  await page.goto(url);
  await configureProvider(page, { url, aiUrl: ai.url, model: "fake-model" });
  await page.goto(url);
  await createIdeaNamed(page, "Notes", "Paprasti užrašai.");
  await openIdea(page, "Notes");
  await addQuestionByHand(page, SEARCH_TITLE);
  await addQuestionByHand(page, META_TITLE);
  await decideMetaByHand(page, META_TITLE, NOTHING_DECIDED);
  for (const [title, decision] of [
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
  await openTab(page, "Visa idėja");
  await page.locator('[data-question-role="meta"]').getByText(META_TITLE).waitFor();
  check(
    "only the meta question stands apart and has a cancel action",
    (await page.getByRole("button", { name: "Atšaukti šį klausimą" }).count()) === 1,
  );
  await capture(page, "meta-question");
  check("without a contradiction no decision has a mark", (await marks(page).count()) === 0);
  await runCheck(page, REAL_CONFLICT, stack);
  await marks(page).first().waitFor();
  check("both decisions of the contradiction carry a mark", (await marks(page).count()) === 2);
  await capture(page, "conflict-marks");
  await openConflict(page);
  check(
    "a mark opens both statements side by side",
    (await option(page, SYNC).isVisible()) && (await option(page, PRIVACY).isVisible()),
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
  await openConflict(page);
  await option(page, "Tinka abu").click();
  await waitUntilSettled(page);
  const sent = stack.ai.requests.length;
  for (let run = 2; run <= 4; run += 1) await runCheck(page, REAL_CONFLICT, stack);
  await page.getByText("Modelis nekviestas").first().waitFor();
  check("four equal checks send one request", stack.ai.requests.length === sent);
  check("the dismissed warning stays away", (await marks(page).count()) === 0);
  await openInternals(page, stack.url, "Darbų žurnalas");
  const cached = page
    .locator("li", { hasText: "Atsako laikas" })
    .filter({ hasText: "Iš talpyklos" });
  await cached.first().waitFor();
  check("the job log marks the three cached checks", (await cached.count()) === 3);
  await capture(page, "cached-checks");
  await page.goto(stack.url);
  await openIdea(page, "Notes");

  await decideByHand(page, SEARCH_TITLE, "Paieška pagal žodį.");
  await runCheck(page, REAL_CONFLICT.replaceAll("Q2", "Q3").replaceAll("Q1", "Q2"), stack);
  check(
    "after a new decision the model runs, and knows the dismissed pair",
    stack.ai.requests.length === sent + 1 &&
      Boolean(stack.ai.requests.at(-1)?.user.includes("Settled pairs: Q")),
  );
  check("the reported pair does not come back", (await marks(page).count()) === 0);
};

const resolveAndUndo = async (page: Page, stack: Stack): Promise<void> => {
  await undoFromHistory(page);
  check("an undo opens a dismissed pair again", true);
  await openConflict(page);
  await option(page, PRIVACY).click();
  await waitUntilSettled(page);
  await capture(page, "conflict-resolved");
  const syncDecision = (): Promise<string> =>
    page.locator("[data-decision]").filter({ hasText: SYNC_TITLE }).innerText();
  check("the losing decision takes the chosen text", (await syncDecision()).includes(PRIVACY));

  await runCheck(page, REAL_CONFLICT.replaceAll("Q2", "Q3").replaceAll("Q1", "Q2"), stack);
  check("a resolved pair does not come back", (await marks(page).count()) === 0);

  await undoFromHistory(page);
  check("an undo gives the losing decision back", (await syncDecision()).includes(SYNC));
};

const cancelMeta = async (page: Page): Promise<void> => {
  await button(page, "Atšaukti šį klausimą").click();
  await page.locator("[data-question-role]").waitFor({ state: "detached" });
  await openPart(page, "Istorija");
  await openPart(page, "Atšaukti klausimai");
  check(
    "one press cancels the meta question, and the history keeps it",
    await page.getByText(META_TITLE).isVisible(),
  );
};

/** The check runs only by hand here, so each request in the count comes from a press. */
const checkLocally = async (page: Page, { url }: Stack): Promise<void> => {
  await setTier(page, url, { work: "Nuoseklumo patikra", tier: "Lokalus", trigger: "manual" });
  await page.goto(url);
  await openIdea(page, "Notes");
};

const stopLocalLoop = async (page: Page, stack: Stack, local: FakeLocal): Promise<void> => {
  await checkLocally(page, stack);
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
  await chooseAction(page, CHECK);
  await alert.getByText("same text").waitFor({ state: "attached" });
  check("a self-conflict stops after one local call", localChecks().length === 1);

  await chooseAction(page, CHECK);
  await alert.getByText("dar kartą nekviestas").waitFor({ state: "attached" });
  const logged = (await readDebugEntries(page)).filter(
    ({ jobKind, tier }) => jobKind === "consistency" && tier === "local",
  );
  check(
    "the same input is not sent to the local model again",
    localChecks().length === 1 && logged.length === 1,
    `${localChecks().length} calls, ${logged.length} entries`,
  );
  check(
    "only the paid retry is left, and it waits for a click",
    (await alert.getByRole("button", { name: PAID_RETRY }).isVisible()) &&
      (await alert.getByRole("button", { name: "nemokamai" }).count()) === 0 &&
      stack.ai.requests.length === sent,
    await alert.innerText(),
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
