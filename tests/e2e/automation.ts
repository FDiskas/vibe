/** Proves that local jobs start on their events, one at a time, and never lead to a paid request. */
import type { Page } from "playwright";
import { readDebugEntries } from "./debug-entries";
import { installFakeLocal, usualAnswer, type FakeLocal } from "./fake-local";
import { check, createCamera, newDevice } from "./harness";
import { pick, pngOf, removeButton, undoLast, waitForPreviews } from "./image-actions";
import {
  addQuestionByHand,
  button,
  configureProvider,
  createIdeaNamed,
  decideByHand,
  openIdea,
  openInternals,
  sendMessage,
  setTier,
} from "./page-actions";
import { runWithStack, type Stack } from "./stack";
import { openTab } from "./wizard-actions";

const TITLE = "Automatinė idėja";
const LOCAL_ANSWER = "Vietinis atsakymas.";
const LOCAL_ERROR = "Vietinis modelis sugedo: E2E-8";
const DEBOUNCE_MS = 10_000;
const QUIET_MS = 2000;
const SLOW_MS = 15_000;
const DECISIONS = ["Kas moka?", "Kas mato?", "Kas keičia?"];
const capture = await createCamera();

/** The internal instruction that names each kind of job. */
const MARKERS = {
  title: "Name this product idea",
  topics: "Return tags for",
  glossary: "canonical domain terms",
  summary: "Summarize constraints",
  preCheck: "Compare the changed decisions",
  embeddings: "Rank the four",
  reply: "proposedDescription",
  images: "Describe the reference images",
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
  await openIdea(page, TITLE);
};

const setReply = async (page: Page, { url }: Stack, trigger: "auto" | "manual"): Promise<void> => {
  await setTier(page, url, { work: "Atsakymas apie idėją", tier: "Lokalus", trigger });
  await page.goto(url);
  await openIdea(page, TITLE);
};

const replyByItself = async (page: Page, stack: Stack, local: FakeLocal): Promise<void> => {
  const replies = () => countOf(local, MARKERS.reply);
  await sendMessage(page, "Žinutė su mokama pakopa");
  await page.waitForTimeout(QUIET_MS);
  check(
    "a message starts no paid job while the price of the model is unknown",
    replies() === 0 && stack.ai.requests.length === 0,
  );

  await setReply(page, stack, "auto");
  await sendMessage(page, "Žinutė su vietine pakopa");
  await page.getByText(LOCAL_ANSWER).first().waitFor();
  check("with Lokalus and Automatinis a message gets a reply without a button", replies() === 1);

  await setReply(page, stack, "manual");
  await sendMessage(page, "Žinutė su rankiniu paleidimu");
  await page.waitForTimeout(QUIET_MS);
  check("with Rankinis a message starts nothing", replies() === 1);
  await button(page, "Gauti atsakymą").click();
  await page.getByText(LOCAL_ANSWER).nth(1).waitFor();
  check("with Rankinis the button still works", replies() === 2);
};

const failByItself = async (page: Page, stack: Stack, local: FakeLocal): Promise<void> => {
  await setReply(page, stack, "auto");
  local.answer = () => {
    throw new Error(LOCAL_ERROR);
  };
  await sendMessage(page, "Žinutė su klaida");
  const alert = page.getByRole("alert").filter({ hasText: "Atsakymas apie idėją: nepavyko" });
  await alert.waitFor();
  await alert.getByRole("button", { name: /Bandyti su stipresniu modeliu/ }).waitFor();
  await page.waitForTimeout(QUIET_MS);
  const paid = (await readDebugEntries(page)).filter(({ tier }) => tier !== "local");
  check(
    "a failed automatic job shows its error, asks, and sends nothing paid",
    ((await alert.textContent()) ?? "").includes(LOCAL_ERROR) &&
      stack.ai.requests.length === 0 &&
      paid.length === 0,
  );
  await capture(page, "automatic-failure");
  await openTab(page, "Žingsnis");
  await alert.waitFor();
  check("the step says that an automatic job stopped, and offers the way on", true);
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
  await sendMessage(page, "Žinutė prieš išeinant");
  await page
    .getByText(/pristabdyta: vietinis modelis nedirba, kol atverta kita kortelė/)
    .first()
    .waitFor();
  check("an automatic job waits while the tab is hidden", local.calls.length === before);
  await setVisibility("visible");
  await openTab(page, "Aptarimas");
  await page.getByText(LOCAL_ANSWER).nth(2).waitFor();
  check("it continues when the tab is visible again", local.calls.length === before + 1);
};

const decideInARow = async (page: Page, stack: Stack, local: FakeLocal): Promise<void> => {
  for (const title of DECISIONS) await addQuestionByHand(page, title);
  const consistencyBefore = stack.ai.requests.length;
  for (const title of DECISIONS) await decideByHand(page, title, `Sprendimas: ${title}`);
  check("slow jobs wait for more decisions", countOf(local, MARKERS.glossary) === 0);
  await waitForCalls(
    page,
    () => countOf(local, MARKERS.glossary) > 0 && countOf(local, MARKERS.summary) > 0,
  );
  await page.waitForTimeout(QUIET_MS);
  const runs = [MARKERS.glossary, MARKERS.summary, MARKERS.preCheck].map((m) => countOf(local, m));
  check(
    "three decisions start one glossary and one summary run, and no separate pre-check",
    runs.join() === "1,1,0",
    runs,
  );
  check("embeddings run after decisions", countOf(local, MARKERS.embeddings) > 0);
  check(
    "nothing paid checks the decisions while the price is unknown",
    stack.ai.requests.length === consistencyBefore,
  );
  check("local jobs never run at the same time", local.mostAtOnce === 1, local.mostAtOnce);
};

/** Waits longer than the quiet time after an image, so a run that should not come would show. */
const IMAGES_SETTLED_MS = 8000;

const describeImages = async (page: Page, stack: Stack, local: FakeLocal): Promise<void> => {
  const runs = () => countOf(local, MARKERS.images);
  const paidBefore = stack.ai.requests.length;
  await openTab(page, "Visa idėja");
  const idea = page.getByRole("dialog");
  await pick(idea, [await pngOf(stack, "pirmas.png", 800), await pngOf(stack, "antras.png", 500)]);
  await waitForPreviews(idea, 2);
  await waitForCalls(page, () => runs() > 0);
  await page.waitForTimeout(IMAGES_SETTLED_MS);
  check("two new images get their notes in one local run", runs() === 1, runs());

  await removeButton(idea, "antras.png").click();
  await undoLast(page);
  await waitForPreviews(idea, 2);
  await page.waitForTimeout(IMAGES_SETTLED_MS);
  check("an undo uses the notes that exist", runs() === 1, runs());
  await removeButton(idea, "antras.png").click();
  await waitForCalls(page, () => runs() > 1);
  check("the image that is left gets new notes", runs() === 2, runs());

  await removeButton(idea, "pirmas.png").click();
  await page.waitForTimeout(IMAGES_SETTLED_MS);
  const failures = await page.getByText(/Vaizdo aprašymas: nepavyko/).count();
  check("an idea without images starts nothing and shows no error", runs() === 2 && failures === 0);
  check("notes about images are never paid", stack.ai.requests.length === paidBefore);
};

const stopFromQueue = async (page: Page, { url }: Stack, local: FakeLocal): Promise<void> => {
  local.delayMs = SLOW_MS;
  await page.goto(url);
  await createIdeaNamed(page, "Eilės idėja");
  await button(page, "DI darbai").click();
  const queue = page.locator("[data-slot=popover-content]");
  await queue.getByText(/automatiškai · eilėje/).waitFor();
  await queue.getByText(/automatiškai · praėjo/).waitFor();
  check("the queue shows the running and the waiting automatic job", true);
  await capture(page, "job-queue");
  const stops = queue.getByRole("button", { name: "Sustabdyti", exact: true });
  // The new name of the idea already ended the title job, or it still stands in the queue.
  while ((await stops.count()) > 0) {
    await stops.first().click();
    await page.waitForTimeout(500);
  }
  await queue.getByText("Visi darbai baigti.").waitFor();
  check("every automatic job can be stopped", true);
  local.delayMs = 100;
};

const readMarks = async (page: Page, { url }: Stack): Promise<void> => {
  await openInternals(page, url, "Darbų žurnalas");
  await page.locator("#internals-idea").click();
  await page.getByRole("option", { name: TITLE }).click();
  await page.locator("summary", { hasText: "Darbų žurnalas" }).click();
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

await runWithStack({ name: "automation", portOffset: 9, hasRelay: false }, async (stack) => {
  const { context, page } = await newDevice(stack.browser, "automation");
  const local = await installFakeLocal(context);
  await page.goto(stack.url);
  await configureProvider(page, { url: stack.url, aiUrl: stack.ai.url, model: "fake-model" });
  await createIdea(page, stack, local);
  await replyByItself(page, stack, local);
  await failByItself(page, stack, local);
  await waitWhileHidden(page, local);
  await decideInARow(page, stack, local);
  await describeImages(page, stack, local);
  await stopFromQueue(page, stack, local);
  await readMarks(page, stack);
  check(
    "no paid request while the price of the model is unknown",
    stack.ai.requests.length === 0,
    stack.ai.requests.length,
  );
});
