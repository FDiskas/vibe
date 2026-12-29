/** Proves that local jobs start on their events, one at a time, and never lead to a paid request. */
import type { Page } from "playwright";
import { readDebugEntries } from "./debug-entries";
import { installFakeLocal, usualAnswer, type FakeLocal } from "./fake-local";
import { check, createCamera, newDevice } from "./harness";
import {
  addQuestionByHand,
  button,
  configureProvider,
  createIdeaNamed,
  decideByHand,
  openBlock,
  section,
  typeInEditor,
} from "./page-actions";
import { runWithStack, type Stack } from "./stack";

const TITLE = "Automatinė idėja";
const LOCAL_ANSWER = "Vietinis atsakymas.";
const LOCAL_ERROR = "Vietinis modelis sugedo: E2E-8";
const DEBOUNCE_MS = 10_000;
const QUIET_MS = 2000;
const SLOW_MS = 5000;
const DECISIONS = ["Kas moka?", "Kas mato?", "Kas keičia?"];
const capture = await createCamera();

/** The internal instruction that names each kind of job. */
const MARKERS = {
  title: "single index title",
  topics: "Return tags for",
  glossary: "canonical domain terms",
  summary: "Summarize constraints",
  preCheck: "Compare the marked changes",
  embeddings: "Rank the four",
  reply: "proposedDescription",
};
const countOf = ({ calls }: FakeLocal, marker: string): number =>
  calls.filter(({ system }) => system.includes(marker)).length;

const waitForCalls = async (page: Page, isReached: () => boolean): Promise<void> => {
  const deadline = Date.now() + 2 * DEBOUNCE_MS;
  while (!isReached() && Date.now() < deadline) await page.waitForTimeout(100);
};

const createIdea = async (page: Page, { url }: Stack, local: FakeLocal): Promise<void> => {
  await page.goto(url);
  await createIdeaNamed(page, TITLE, "Aprašymas.");
  await waitForCalls(page, () => local.calls.length >= 2);
  await page.waitForTimeout(QUIET_MS);
  check(
    "a new idea gets its title and tags once, one job at a time",
    countOf(local, MARKERS.title) === 1 &&
      countOf(local, MARKERS.topics) === 1 &&
      local.mostAtOnce === 1,
    `${local.calls.length} calls, ${local.mostAtOnce} at once`,
  );
  await page.getByRole("link", { name: TITLE }).click();
};

const send = async (page: Page, text: string): Promise<void> => {
  await typeInEditor(page, "Parašykite mintį arba klausimą", text);
  await button(page, "Siųsti").click();
  await page.getByText(text).first().waitFor();
};

const setReply = async (page: Page, { url }: Stack, trigger: string): Promise<void> => {
  await page.goto(`${url}/settings/ai`);
  await openBlock(page, "Automatinis modelių parinkimas");
  await page.getByRole("radio", { name: "Atsakymas apie idėją · Lokalus" }).click();
  await page.getByLabel("Atsakymas apie idėją · paleidimas").selectOption(trigger);
  await page.waitForTimeout(500);
  await page.goto(url);
  await page.getByRole("link", { name: TITLE }).click();
};

const replyByItself = async (page: Page, stack: Stack, local: FakeLocal): Promise<void> => {
  const replies = () => countOf(local, MARKERS.reply);
  await send(page, "Žinutė su mokama pakopa");
  await page.waitForTimeout(QUIET_MS);
  check(
    "with default settings a message starts no paid job",
    replies() === 0 && stack.ai.requests.length === 0,
  );

  await setReply(page, stack, "auto");
  await send(page, "Žinutė su vietine pakopa");
  await page.getByText(LOCAL_ANSWER).first().waitFor();
  check("with Lokalus and Automatinis a message gets a reply without a button", replies() === 1);

  await setReply(page, stack, "manual");
  await send(page, "Žinutė su rankiniu paleidimu");
  await page.waitForTimeout(QUIET_MS);
  check("with Rankinis a message starts nothing", replies() === 1);
  await button(page, "Generuoti atsakymą").click();
  await page.getByText(LOCAL_ANSWER).nth(1).waitFor();
  check("with Rankinis the button still works", replies() === 2);
};

const failByItself = async (page: Page, stack: Stack, local: FakeLocal): Promise<void> => {
  await setReply(page, stack, "auto");
  local.answer = () => {
    throw new Error(LOCAL_ERROR);
  };
  await send(page, "Žinutė su klaida");
  const alert = page.getByRole("alert").filter({ hasText: "Atsakymas apie idėją: nepavyko" });
  await alert.waitFor();
  await alert.getByRole("button", { name: /Eskaluoti į mokamą API/ }).waitFor();
  await page.waitForTimeout(QUIET_MS);
  const paid = (await readDebugEntries(page)).filter(({ tier }) => tier !== "local");
  check(
    "a failed automatic job shows its error, asks, and sends nothing paid",
    (await alert.innerText()).includes(LOCAL_ERROR) &&
      stack.ai.requests.length === 0 &&
      paid.length === 0,
  );
  await capture(page, "automatic-failure");
  await page.keyboard.press("Escape");
  await page.getByText("Sustojo DI darbai: 1").waitFor();
  check("the card says that an automatic job stopped", true);
  await page.getByRole("link", { name: TITLE }).click();
  await alert.getByRole("button", { name: "Uždaryti" }).click();
  await alert.waitFor({ state: "detached" });
  local.answer = usualAnswer;
};

const waitWhileHidden = async (page: Page, local: FakeLocal): Promise<void> => {
  const setVisibility = (state: string) =>
    page.evaluate((value) => {
      Object.defineProperty(document, "visibilityState", { configurable: true, value });
      document.dispatchEvent(new Event("visibilitychange"));
    }, state);
  await setVisibility("hidden");
  const before = local.calls.length;
  await send(page, "Žinutė prieš išeinant");
  await page
    .getByText(/laukia, kol grįšite į kortelę/)
    .first()
    .waitFor();
  check("an automatic job waits while the tab is hidden", local.calls.length === before);
  await setVisibility("visible");
  await page.getByText(LOCAL_ANSWER).nth(2).waitFor();
  check("it continues when the tab is visible again", local.calls.length === before + 1);
};

const decideInARow = async (page: Page, stack: Stack, local: FakeLocal): Promise<void> => {
  await section(page, "Klausimai");
  for (const title of DECISIONS) await addQuestionByHand(page, title);
  const consistencyBefore = stack.ai.requests.length;
  for (const title of DECISIONS) await decideByHand(page, title, `Sprendimas: ${title}`);
  check("slow jobs wait for more decisions", countOf(local, MARKERS.glossary) === 0);
  await waitForCalls(
    page,
    () =>
      countOf(local, MARKERS.glossary) > 0 &&
      countOf(local, MARKERS.summary) > 0 &&
      countOf(local, MARKERS.preCheck) > 0,
  );
  await page.waitForTimeout(QUIET_MS);
  const runs = [MARKERS.glossary, MARKERS.summary, MARKERS.preCheck].map((m) => countOf(local, m));
  check(
    "three decisions start one glossary, summary and pre-check run",
    runs.join() === "1,1,1",
    runs,
  );
  check("embeddings run after decisions", countOf(local, MARKERS.embeddings) > 0);
  check("the final check stays manual", stack.ai.requests.length === consistencyBefore);
  check("local jobs never run at the same time", local.mostAtOnce === 1, local.mostAtOnce);
};

const stopFromQueue = async (page: Page, { url }: Stack, local: FakeLocal): Promise<void> => {
  local.delayMs = SLOW_MS;
  await page.goto(url);
  await createIdeaNamed(page, "Eilės idėja");
  await button(page, "DI darbų eilė").click();
  const queue = page.locator("[data-slot=popover-content]");
  await queue.getByText(/automatiškai · eilėje/).waitFor();
  await queue.getByText(/automatiškai · praėjo/).waitFor();
  check("the queue shows the running and the waiting automatic job", true);
  await capture(page, "job-queue");
  for (let left = 2; left > 0; left -= 1)
    await queue.getByRole("button", { name: "Sustabdyti" }).first().click();
  await queue.waitFor({ state: "detached" });
  check("every automatic job can be stopped", true);
  local.delayMs = 100;
};

const readMarks = async (page: Page, { url }: Stack): Promise<void> => {
  await page.goto(url);
  await page.getByRole("link", { name: TITLE }).click();
  await section(page, "Fono darbų logai");
  const log = page.locator("li", { hasText: "Atsako laikas" });
  check(
    "the job log marks automatic jobs",
    (await log.filter({ hasText: "automatinis" }).count()) > 0,
  );
  const entries = await readDebugEntries(page);
  check(
    "the debug log marks automatic jobs and keeps ten entries",
    entries.some(({ automatic }) => automatic) && entries.length === 10,
    entries.length,
  );
};

/** The owner allows paid automation here. The cap must still stop it. */
const payWithPermission = async (page: Page, stack: Stack): Promise<void> => {
  const openSettings = async (): Promise<void> => {
    await page.goto(`${stack.url}/settings/ai`);
    await openBlock(page, "Automatinis modelių parinkimas");
    await openBlock(page, "Automatiniai darbai");
  };
  await openSettings();
  await button(page, "Pridėti į kainų lentelę").click();
  const form = page.locator("form").filter({ hasText: "fake-model" });
  for (const input of await form.locator("input").all()) await input.fill("10");
  await form.locator("button").click();
  await page.getByRole("radio", { name: "Atsakymas apie idėją · Pigus" }).click();
  await page.getByRole("switch", { name: "Leisti automatinius mokamus darbus" }).click();
  await page.waitForTimeout(500);
  const sendMessage = async (text: string): Promise<void> => {
    await page.goto(stack.url);
    await page.getByRole("link", { name: TITLE }).click();
    await send(page, text);
    await page.waitForTimeout(QUIET_MS);
  };
  await sendMessage("Žinutė be biudžeto");
  check("the permission without a budget starts nothing paid", stack.ai.requests.length === 0);

  const setBudget = async (euros: string): Promise<void> => {
    await openSettings();
    await page.getByLabel(/Mėnesio biudžetas/).fill(euros);
    await page.getByLabel(/Mėnesio biudžetas/).blur();
    await page.waitForTimeout(500);
  };
  await setBudget("1");
  await sendMessage("Žinutė su biudžetu");
  check("with a budget one message starts one paid reply", stack.ai.requests.length === 1);
  await setBudget("0.016");
  await sendMessage("Žinutė virš biudžeto");
  check("a reply over the monthly cap does not start", stack.ai.requests.length === 1);
};

await runWithStack({ name: "automation", portOffset: 9 }, async (stack) => {
  const { context, page } = await newDevice(stack.browser, "automation");
  const local = await installFakeLocal(context);
  await page.goto(stack.url);
  await button(page, "Pradėti be DI").click();
  await configureProvider(page, { url: stack.url, aiUrl: stack.ai.url, model: "fake-model" });
  await createIdea(page, stack, local);
  await replyByItself(page, stack, local);
  await failByItself(page, stack, local);
  await waitWhileHidden(page, local);
  await decideInARow(page, stack, local);
  await stopFromQueue(page, stack, local);
  await readMarks(page, stack);
  check(
    "no paid request before the owner allows it",
    stack.ai.requests.length === 0,
    stack.ai.requests.length,
  );
  await payWithPermission(page, stack);
});
