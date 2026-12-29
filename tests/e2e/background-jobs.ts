/** Proves that AI jobs live outside the page, can be stopped, and show their numbers in the log. */
import type { BrowserContext, Page } from "playwright";
import { check, createCamera, newDevice } from "./harness";
import { button, createIdeaNamed, section } from "./page-actions";
import { runWithStack, type Stack } from "./stack";

const SECRET_KEY = "sk-e2e-BACKGROUND-1234567890";
const TITLES = ["Pirma idėja", "Antra idėja"];
const ANSWER = "Panašių produktų netikrinau";
const SLOW_ANSWER_MS = 2500;
const NEVER_MS = 60_000;
const STOPPED_WORKER_TIMEOUT = 30_000;
const capture = await createCamera();

const configureAi = async (page: Page, { url, ai }: Stack): Promise<void> => {
  await page.goto(`${url}/settings/ai`);
  await page.locator("#provider").click();
  await page.getByRole("option", { name: /suderinamas/i }).click();
  await page.getByLabel("Adresas").fill(ai.url);
  await page.getByLabel("API raktas").fill(SECRET_KEY);
  await page.getByRole("button", { name: "Įrašyti" }).last().click();
  await page.getByRole("button", { name: "Modelis" }).click();
  await page.getByRole("button", { name: "fake-model" }).click();
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => undefined));
};

/** After a problem, the retry button of the job takes the place of the usual one. */
const discussButton = (page: Page) => button(page, /Aptarti idėją|Bandyti dar kartą/);

const startDiscussion = async (page: Page, { ai }: Stack): Promise<void> => {
  const before = ai.requests.length;
  await discussButton(page).click();
  while (ai.requests.length === before) await page.waitForTimeout(50);
};

const openIdea = async (page: Page, { url }: Stack, title: string): Promise<void> => {
  await page.goto(url);
  await page.getByRole("link", { name: title }).click();
};

const readRunRecords = (page: Page): Promise<string[]> =>
  page.evaluate(async () => {
    const cache = await caches.open("ai-runs");
    const responses = await Promise.all((await cache.keys()).map((key) => cache.match(key)));
    return Promise.all(responses.map((response) => response!.text()));
  });

const surviveReload = async (page: Page, stack: Stack): Promise<void> => {
  stack.ai.delayMs = SLOW_ANSWER_MS;
  await startDiscussion(page, stack);
  const sent = stack.ai.requests.length;
  const records = await readRunRecords(page);
  check(
    "the stored record of a running job has no key",
    records.length === 1 && !records[0]!.includes(SECRET_KEY),
    `${records.length} record`,
  );
  await page.reload();
  await page
    .getByText(/praėjo/)
    .first()
    .waitFor();
  await page.getByText(ANSWER).waitFor();
  check(
    "a reload does not cancel a job or send it again",
    stack.ai.requests.length === sent,
    `${stack.ai.requests.length - sent} more requests`,
  );
  await page.waitForTimeout(500);
  check("the answer is saved once", (await page.getByText(ANSWER).count()) === 1);
  check("a finished job leaves no record", (await readRunRecords(page)).length === 0);
};

const surviveClosedTab = async (context: BrowserContext, page: Page, stack: Stack) => {
  await startDiscussion(page, stack);
  const sent = stack.ai.requests.length;
  await page.close();
  await Bun.sleep(SLOW_ANSWER_MS + 1000);
  const next = await context.newPage();
  await openIdea(next, stack, TITLES[0]!);
  await next.getByText(ANSWER).nth(1).waitFor();
  check("an answer that came after the tab closed is kept", stack.ai.requests.length === sent);
  return next;
};

const readLog = async (page: Page, stack: Stack): Promise<void> => {
  stack.ai.delayMs = 300;
  stack.ai.failNext(`Quota exceeded for key ${SECRET_KEY}`);
  await button(page, "Aptarti idėją").click();
  await page
    .getByRole("alert")
    .getByText(/nepavyko/)
    .waitFor();
  await section(page, "Fono darbų logai");
  const entries = page.locator("li", { hasText: "Atsako laikas" });
  const failed = await entries.nth(0).innerText();
  const done = await entries.nth(1).innerText();
  check(
    "the log shows input, output, response time and status",
    /Įvestis\s+[\d\s]+simb\.\s+Išvestis\s+\d+\s+simb\.\s+Atsako laikas\s+\d+(,\d)? s/.test(done) &&
      done.includes("Baigta"),
    done.replaceAll("\n", " "),
  );
  check(
    "the log shows the original error without the key",
    failed.includes("Quota exceeded for key") && !failed.includes(SECRET_KEY),
    failed.replaceAll("\n", " "),
  );
  await entries.nth(0).scrollIntoViewIfNeeded();
  await capture(page, "job-log");
};

const waitOffline = async (context: BrowserContext, page: Page, stack: Stack): Promise<void> => {
  const sent = stack.ai.requests.length;
  const answers = await page.getByText(ANSWER).count();
  await context.setOffline(true);
  await discussButton(page).click();
  await page.getByText(/laukia interneto/).waitFor();
  await page.reload();
  await page.getByText(/laukia interneto/).waitFor();
  const sentOffline = stack.ai.requests.length - sent;
  await context.setOffline(false);
  await page.getByText(ANSWER).nth(answers).waitFor();
  check(
    "an offline job survives a reload and starts with the network",
    sentOffline === 0 && stack.ai.requests.length === sent + 1,
  );
};

const stopOne = async (page: Page, stack: Stack): Promise<void> => {
  stack.ai.delayMs = SLOW_ANSWER_MS;
  await openIdea(page, stack, TITLES[1]!);
  await startDiscussion(page, stack);
  await button(page, "Sustabdyti").click();
  await page.getByRole("alert").getByText("aptarimas: sustabdyta").waitFor();
  await page.waitForTimeout(SLOW_ANSWER_MS + 500);
  check("a stopped job adds no answer", (await page.getByText(ANSWER).count()) === 0);
  await capture(page, "job-stopped");
};

/** One tab starts two jobs, and another tab of the same browser stops both. */
const stopAll = async (context: BrowserContext, page: Page, stack: Stack): Promise<void> => {
  stack.ai.delayMs = NEVER_MS;
  for (const title of TITLES) {
    await openIdea(page, stack, title);
    await startDiscussion(page, stack);
  }
  const other = await context.newPage();
  await other.goto(stack.url);
  const stopButton = button(other, "Sustabdyti visus DI darbus (2)");
  await stopButton.waitFor();
  await capture(other, "board-stop-all");
  await stopButton.click();
  await stopButton.waitFor({ state: "detached" });
  await page.getByRole("alert").getByText("aptarimas: sustabdyta").waitFor();
  const sent = stack.ai.requests.length;
  await page.reload();
  await page.getByRole("alert").getByText("aptarimas: sustabdyta").waitFor();
  await page.waitForTimeout(1500);
  check("stopped jobs stay stopped after a reload", stack.ai.requests.length === sent);
  check("stopped jobs leave no record", (await readRunRecords(page)).length === 0);
  await other.close();
};

const loseWorker = async (context: BrowserContext, page: Page, stack: Stack): Promise<void> => {
  await startDiscussion(page, stack);
  const sent = stack.ai.requests.length;
  const devtools = await context.newCDPSession(page);
  await devtools.send("ServiceWorker.enable");
  await devtools.send("ServiceWorker.stopAllWorkers");
  await page
    .getByRole("alert")
    .getByText(/nutraukta/)
    .waitFor({ timeout: STOPPED_WORKER_TIMEOUT });
  check(
    "a job whose worker died waits for the user",
    stack.ai.requests.length === sent,
    `${stack.ai.requests.length - sent} more requests`,
  );
};

await runWithStack({ name: "background", portOffset: 4 }, async (stack) => {
  const { context, page } = await newDevice(stack.browser, "background");
  await page.goto(stack.url);
  await button(page, "Pradėti be DI").click();
  await configureAi(page, stack);
  await page.goto(stack.url);
  for (const title of TITLES) await createIdeaNamed(page, title);
  await openIdea(page, stack, TITLES[0]!);
  await surviveReload(page, stack);
  const next = await surviveClosedTab(context, page, stack);
  next.setDefaultTimeout(10_000);
  await readLog(next, stack);
  await waitOffline(context, next, stack);
  await stopOne(next, stack);
  await stopAll(context, next, stack);
  await loseWorker(context, next, stack);
});
