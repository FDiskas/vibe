/** Proves that Amber works by itself under a monthly cap, and that nothing ends in a dead end. */
import type { Locator, Page } from "playwright";
import { QUESTION_TITLES } from "./fake-ai";
import { check, createCamera, newDevice } from "./harness";
import {
  button,
  closeIdea,
  configureProvider,
  createIdeaNamed,
  openBlock,
  openIdea,
} from "./page-actions";
import { runWithStack, type Stack } from "./stack";
import { primary, startIdea, step, waitForQuestion } from "./wizard-actions";

const SECOND_TITLE = "Idėja be biudžeto";
/** Every request of the fake provider costs 0.0152 € at this price for a million tokens. */
const RATE = "10";
const SPENT_BUDGET = "0.01";
const SLOW_MS = 2500;
const QUIET_MS = 2000;
/** The notice and the dialog move for a moment after a change of the window. */
const SETTLE_MS = 600;
const EXHAUSTED = "Šio mėnesio DI biudžetas išnaudotas";
const capture = await createCamera();

const startWithoutAi = async ({ browser, url }: Stack): Promise<void> => {
  const { page } = await newDevice(browser, "no-ai");
  await page.goto(url);
  await startIdea(page, "Idėja be DI.");
  const setup = primary(page).or(page.locator("[data-primary-action] a"));
  check(
    "without AI the first idea is created and the main button leads to the setup",
    (await setup.innerText()).includes("Prijungti DI"),
  );
  check(
    "without AI nobody asks for a budget",
    (await page.locator("[data-automation-question]").count()) === 0,
  );
  await button(page, "Įrašyti klausimą pačiam").waitFor();
  await button(page, "Tęsti be klausimų").click();
  await step(page, "description").waitFor();
  check("without AI the path goes on by hand", await button(page, "Redaguoti").isVisible());
  await capture(page, "budget-no-ai");
};

const enterPrice = async (page: Page, { url }: Stack): Promise<void> => {
  await page.goto(`${url}/settings/ai`);
  await openBlock(page, "Modelis kiekvienam darbui");
  await button(page, "Pridėti į kainų lentelę").click();
  const form = page.locator("form").filter({ hasText: "fake-model" });
  for (const input of await form.locator("input").all()) await input.fill(RATE);
  await form.locator("button").click();
  await page.waitForTimeout(500);
};

const askOnce = async (page: Page, { url, ai }: Stack): Promise<void> => {
  ai.delayMs = SLOW_MS;
  await page.goto(url);
  await startIdea(page, "Klientai rezervuoja laiką internetu.");
  const question = page.locator("[data-automation-question]");
  await question.waitFor();
  const text = await question.innerText();
  check(
    "the budget question comes after the first idea and tells the cap that holds now",
    text.includes("neišleis daugiau nei 5 €"),
    text.split("\n")[1],
  );
  check(
    "its recommended answer is selected",
    await page.getByRole("radio", { name: "5 € per mėnesį Rekomenduojama" }).isChecked(),
  );
  await page
    .getByText(/automatiškai/)
    .first()
    .waitFor();
  check(
    "an automatic step tells its time and has a stop button",
    await button(page, "Sustabdyti").isVisible(),
  );
  await capture(page, "budget-question");
  await waitForQuestion(page, QUESTION_TITLES[0]!);
  check("the first question comes without an answer about the budget", true);
  ai.delayMs = 100;

  await closeIdea(page);
  const note = page.locator("[data-automation-note]");
  check("the board shows the cap", (await note.innerText()).includes("iki 5 € per mėnesį"));
  await button(page, "Pasirinkti biudžetą").click();
  await question.getByRole("button", { name: "Vėliau" }).click();
  await note.waitFor({ state: "detached" });
  await page.reload();
  await page.getByText("Laiko rezervacija").first().waitFor();
  check("„Vėliau“ ends the question for good", (await note.count()) === 0);
};

/** A tall notice must not hide the buttons at the bottom of the step. */
const checkNoticeRoom = async (page: Page, notice: Locator): Promise<void> => {
  const before = page.viewportSize()!;
  for (const width of [1280, 390, 320]) {
    await page.setViewportSize({ width, height: 800 });
    await page.waitForTimeout(SETTLE_MS);
    const top = (await notice.boundingBox())!.y;
    const dialog = (await page.getByRole("dialog").boundingBox())!;
    const gap = Math.round(top - dialog.y - dialog.height);
    check(`the notice leaves the step free at ${width} px`, gap >= 0, gap);
  }
  await page.setViewportSize(before);
};

const exhaustBudget = async (page: Page, { url, ai }: Stack): Promise<void> => {
  await page.goto(`${url}/settings/ai`);
  const budget = page.getByLabel(/Mėnesio biudžetas/);
  await budget.fill(SPENT_BUDGET);
  await budget.blur();
  await page.getByRole("alert").filter({ hasText: "mėnesio biudžeto" }).waitFor();
  await capture(page, "budget-spent");
  await page.goto(url);
  await openIdea(page, "Laiko rezervacija");
  const sent = ai.requests.length;
  await waitForQuestion(page, QUESTION_TITLES[0]!);
  await primary(page).click();
  const notice = page.locator("[data-sonner-toast]").filter({ hasText: EXHAUSTED });
  await notice.waitFor();
  const pause = page.locator("[data-automation-pause]");
  check(
    "a spent budget stops the automation with one notice and a line with its fix",
    (await notice.count()) === 1 &&
      (await pause.innerText()).includes(EXHAUSTED) &&
      (await pause.getByRole("button", { name: "Keisti biudžetą" }).isVisible()),
  );
  await checkNoticeRoom(page, notice);
  if (await step(page, "question:").isVisible()) await primary(page).click();
  await step(page, "description").waitFor();
  await page.waitForTimeout(QUIET_MS);
  check("nothing paid starts over the cap", ai.requests.length === sent, ai.requests.length - sent);
  const start = button(page, "Paruošti aprašymą");
  const label = await start.innerText();
  check("the button returns with its price", /· apie\s0,\d\d\s€$/.test(label), label);
  await capture(page, "budget-exhausted");
  await start.click();
  await button(page, "Patvirtinti").waitFor();
  await page.waitForTimeout(QUIET_MS);
  check("one press is one request", ai.requests.length === sent + 1, ai.requests.length - sent);
  await closeIdea(page);
};

const failToAsk = async (page: Page, { url, ai }: Stack): Promise<void> => {
  await page.goto(url);
  await createIdeaNamed(page, SECOND_TITLE);
  await openIdea(page, SECOND_TITLE);
  ai.failNext("overloaded");
  await button(page, "Gauti pirmą klausimą").click();
  const alert = page.getByRole("alert").filter({ hasText: "nepavyko" });
  await alert.waitFor();
  const text = await alert.innerText();
  check("a failure tells its reason in plain words", text.includes("Tiekėjo paslauga"), text);
  const ways = ["Bandyti dar kartą", "Įrašyti klausimą pačiam", "Tęsti be klausimų"];
  const shown = await Promise.all(ways.map((name) => button(page, name).isEnabled()));
  check("a failure offers a retry, a way by hand and a way on", shown.every(Boolean), ways);
  await capture(page, "budget-failure");
  await button(page, "Tęsti be klausimų").click();
  await step(page, "description").waitFor();
  check("a failed question does not hold the idea", true);
};

await runWithStack({ name: "budget", portOffset: 31, hasRelay: false }, async (stack) => {
  await startWithoutAi(stack);
  const { page } = await newDevice(stack.browser, "budget");
  await page.goto(stack.url);
  await configureProvider(page, { url: stack.url, aiUrl: stack.ai.url, model: "fake-model" });
  await enterPrice(page, stack);
  await askOnce(page, stack);
  await exhaustBudget(page, stack);
  await failToAsk(page, stack);
});
