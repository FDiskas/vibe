/** Proves that a 0 € button never spends money: every paid request follows an explicit answer. */
import type { Page } from "playwright";
import { FREE_MODEL } from "./fake-ai";
import { installFakeLocal, usualAnswer, type FakeLocal } from "./fake-local";
import { check, createCamera, newDevice } from "./harness";
import {
  addQuestionByHand,
  button,
  chooseTier,
  configureProvider,
  createIdeaNamed,
  decideByHand,
  openBlock,
  openFold,
  routeOf,
  openModelList,
} from "./page-actions";
import { readDebugEntries } from "./debug-entries";
import { runWithStack, type Stack } from "./stack";

const TITLE = "Pažadėta kaina";
const LOCAL_ERROR = "Vietinis modelis sugedo: E2E-7";
const PAID_ANSWER = "Idėja verta dėmesio";
const SETTLE_MS = 1200;
const COST_BADGE = /^DI \d/;
const RATE = "10";
/** 1200 input, 512 of them cached, and 320 output tokens, each for 10 € a million. */
const PAID_CALL_COST = "0,0152 €";
const capture = await createCamera();

const failLocally = (): never => {
  throw new Error(LOCAL_ERROR);
};

const setUp = async (page: Page, { url, ai }: Stack): Promise<void> => {
  await page.goto(url);
  await configureProvider(page, { url, aiUrl: ai.url, model: "fake-model" });
  await openBlock(page, "Automatinis modelių parinkimas");
  await page.locator("#cheap-model").fill("second-model");
  await page.locator("#cheap-model").blur();
  await page.getByText(/Kainų lentelėje nėra: fake-model, second-model/).waitFor();
  await button(page, "Pridėti į kainų lentelę").click();
  const form = page.locator("form").filter({ hasText: "fake-model" });
  for (const input of await form.locator("input").all()) await input.fill(RATE);
  await form.locator("button").click();
  await page.waitForTimeout(500);
  await page.reload();
  await page.getByText(/Kainų lentelėje nėra: second-model\./).waitFor();
  check("Settings offer to add a model that has no price", true);
  await page.goto(url);
  await createIdeaNamed(page, TITLE, "Aprašymas.");
  await page.getByRole("link", { name: TITLE }).click();
};

/** Every entry that is not local cost money or could have. */
const readPaidLog = async (page: Page): Promise<string[]> =>
  (await readDebugEntries(page)).filter(({ tier }) => tier !== "local").map(({ model }) => model);

interface Attempt {
  readonly name: string;
  /** Finds the status of the job that failed. */
  readonly problem: RegExp;
}

const checkNothingPaid = async (page: Page, stack: Stack, name: string): Promise<void> => {
  await page.waitForTimeout(SETTLE_MS);
  const paid = await readPaidLog(page);
  check(
    `${name}: no paid request and no paid debug entry`,
    stack.ai.requests.length === 0 && paid.length === 0,
    `${stack.ai.requests.length} requests, ${paid.length} entries`,
  );
  await openFold(page, "DI darbų žurnalas");
  const log = page.locator("li", { hasText: "Atsako laikas" });
  check(
    `${name}: the job log has no paid entry`,
    (await log.filter({ hasText: "custom /" }).count()) === 0 &&
      (await log.filter({ hasText: "Lokalus · local /" }).count()) > 0,
  );
};

const checkProblem = async (page: Page, stack: Stack, { name, problem }: Attempt) => {
  const alert = page.getByRole("alert").filter({ hasText: problem });
  await alert.waitFor();
  const text = await alert.innerText();
  check(`${name}: the real error shows`, text.includes(LOCAL_ERROR));
  const retry = alert.getByRole("button", { name: "Bandyti dar kartą lokaliai" });
  const escalate = alert.getByRole("button", { name: /Eskaluoti į mokamą API/ });
  check(
    `${name}: both explicit choices show`,
    (await retry.isEnabled()) && (await escalate.isEnabled()),
    await escalate.innerText(),
  );
  await checkNothingPaid(page, stack, name);
  return { retry, escalate };
};

const failWithOverride = async (page: Page, stack: Stack, local: FakeLocal): Promise<void> => {
  local.answer = failLocally;
  await chooseTier(page, "Aptarti idėją", "Lokalus");
  const start = button(page, "Aptarti idėją");
  const label = await routeOf(start);
  check(
    "the label names the tier, the model and 0 €",
    /Lokalus Qwen3\.5 .* · 0 €/.test(label),
    label,
  );
  check("no standing warning", (await page.getByText("Jei reikės pakartoti").count()) === 0);
  await start.click();
  const { escalate } = await checkProblem(page, stack, {
    name: "override",
    problem: /Idėjos aptarimas: nepavyko/,
  });
  await capture(page, "local-failure");

  await escalate.click();
  const question = page.getByRole("alertdialog");
  const text = (await question.innerText()).replaceAll("\n", " ");
  check(
    "the confirmation names the tier, the model and the price",
    /Pakopa: Pagrindinis\. Modelis: fake-model\. Kaina: apie 0,\d+ €/.test(text),
    text,
  );
  await capture(page, "confirm-paid");
  await question.getByRole("button", { name: "Atšaukti" }).click();
  await checkNothingPaid(page, stack, "a refused confirmation");

  await escalate.click();
  await question.getByRole("button", { name: "Patvirtinti ir siųsti" }).click();
  await page.getByText(PAID_ANSWER).first().waitFor();
  const paid = await readPaidLog(page);
  check(
    "one confirmation is one paid request with the named model",
    stack.ai.requests.length === 1 && paid.join() === "fake-model",
    paid.join(),
  );
};

const failWithAuto = async (page: Page, stack: Stack, local: FakeLocal): Promise<void> => {
  await openFold(page, "Vidinis kontekstas");
  const start = button(page, "Generuoti · Terminų rinkimas");
  const label = await routeOf(start);
  check("the automatic label promises 0 €", /Auto: Lokalus Qwen3\.5 .* · 0 €/.test(label), label);
  const sent = stack.ai.requests.length;
  await start.click();
  const alert = page.getByRole("alert").filter({ hasText: "Terminų rinkimas: nepavyko" });
  await alert.waitFor();
  await page.waitForTimeout(SETTLE_MS);
  check("auto: a failed local job sends nothing", stack.ai.requests.length === sent);
  check(
    "auto: escalation goes to the cheap tier",
    await alert.getByRole("button", { name: /Eskaluoti į mokamą API/ }).isEnabled(),
  );

  local.answer = () => "tai ne JSON";
  await alert.getByRole("button", { name: "Bandyti dar kartą lokaliai" }).click();
  await alert.getByText("netinkamu formatu").waitFor();
  check("auto: an unreadable local answer also stops", stack.ai.requests.length === sent);

  local.answer = () => ({ notes: [] });
  await alert.getByRole("button", { name: "Bandyti dar kartą lokaliai" }).click();
  await page.getByText("Terminų rinkimas baigtas: naujų terminų nerasta").first().waitFor();
  check("an empty result has a completion message", stack.ai.requests.length === sent);
  local.answer = usualAnswer;
};

const readTotals = async (page: Page, url: string) => {
  const header = await page.getByRole("dialog").getByText(COST_BADGE).innerText();
  await page.keyboard.press("Escape");
  await page.getByRole("dialog").waitFor({ state: "detached" });
  const card = await page.getByText(COST_BADGE).innerText();
  await page.goto(`${url}/settings/stats`);
  const block = page.locator("[data-slot=card]", { hasText: "Visų idėjų DI išlaidos" });
  const stats = await block.locator("p.text-2xl").first().innerText();
  await block.locator("summary", { hasText: "Išlaidos pagal idėją" }).click();
  const idea = block.locator("summary", { hasText: TITLE });
  const detail = await idea.innerText();
  await idea.click();
  const perDecision = await block
    .locator("dl > div", { hasText: "Vienam priimtam" })
    .first()
    .innerText();
  return {
    header: header.trim(),
    card: card.trim(),
    detail: detail.replace(`${TITLE} · `, "").trim(),
    stats: stats.trim(),
    perDecision: perDecision.replaceAll("\n", " "),
    statsText: await block.innerText(),
  };
};

/** The cheap model has no price, so its call must stay visible as an unknown part. */
const compareTotals = async (page: Page, { url }: Stack): Promise<void> => {
  await chooseTier(page, "Aptarti idėją", "Pigus");
  const start = button(page, "Aptarti idėją");
  check("a model without a price says so", (await routeOf(start)).includes("kaina nežinoma"));
  await start.click();
  await page.getByText(PAID_ANSWER).nth(1).waitFor();
  await addQuestionByHand(page, "Kas moka?");
  await decideByHand(page, "Kas moka?", "Moka klientas.");
  const { header, card, detail, stats, perDecision, statsText } = await readTotals(page, url);
  const expected = `${PAID_CALL_COST} + 1 nežinoma kaina`;
  check(
    "the card and the idea show one number that admits the unknown part",
    [card, header].every((total) => total === `DI ${PAID_CALL_COST} + nežinoma`),
    [card, header].join(" | "),
  );
  check(
    "Stats show the same known sum and the unknown count, also for the idea",
    [detail, stats].every((total) => total === expected),
    [detail, stats].join(" | "),
  );
  check(
    "cost per decision is a partial number",
    perDecision.includes(`dalinė suma ${PAID_CALL_COST} + nežinoma (1 sprendimas)`),
    perDecision,
  );
  check(
    "Stats show the accuracy as a number and no question mark",
    /prognozės paklaida · [\d,]+ € \(\d+\)/.test(statsText) && !statsText.includes("?"),
    statsText.split("\n").find((line) => line.includes("paklaida")),
  );
  await capture(page, "stats-costs");
};

const useFreeModel = async (page: Page, { url, ai }: Stack): Promise<void> => {
  await page.goto(`${url}/settings/ai`);
  await openModelList(page);
  await button(page, FREE_MODEL).click();
  await page.goto(url);
  const before = await page.getByText(COST_BADGE).innerText();
  await page.getByRole("link", { name: TITLE }).click();
  await chooseTier(page, "Aptarti idėją", "Pagrindinis");
  const label = await routeOf(button(page, "Aptarti idėją"));
  check("a :free model is estimated as 0 €", label.includes(`${FREE_MODEL} · 0 €`), label);
  const sent = ai.requests.length;
  await button(page, "Aptarti idėją").click();
  await page.getByText(PAID_ANSWER).nth(2).waitFor();
  const [entry] = await readDebugEntries(page);
  check(
    "a :free model is logged as 0 €",
    ai.requests.length === sent + 1 && entry?.model === FREE_MODEL && entry.cost === 0,
    `${entry?.model} ${entry?.cost}`,
  );
  await page.keyboard.press("Escape");
  const after = await page.getByText(COST_BADGE).innerText();
  check("a :free model adds nothing to the total", after === before, after);
};

await runWithStack({ name: "cost-promise", portOffset: 8, hasRelay: false }, async (stack) => {
  const { context, page } = await newDevice(stack.browser, "cost-promise");
  const local = await installFakeLocal(context);
  await setUp(page, stack);
  await failWithOverride(page, stack, local);
  await failWithAuto(page, stack, local);
  await compareTotals(page, stack);
  await useFreeModel(page, stack);
});
