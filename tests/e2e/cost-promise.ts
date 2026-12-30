/** Proves that a 0 € button never spends money: every paid request follows an explicit answer. */
import type { Page } from "playwright";
import { FREE_MODEL } from "./fake-ai";
import { installFakeLocal, usualAnswer, type FakeLocal } from "./fake-local";
import { check, createCamera, newDevice } from "./harness";
import {
  addQuestionByHand,
  askAmber,
  button,
  closeIdea,
  configureProvider,
  createIdeaNamed,
  decideByHand,
  openBlock,
  openIdea,
  openInternals,
  openModelList,
  routeOf,
  sendMessage,
  setLevel,
  setTier,
} from "./page-actions";
import { readDebugEntries } from "./debug-entries";
import { runWithStack, type Stack } from "./stack";
import { openTab } from "./wizard-actions";

const TITLE = "Pažadėta kaina";
const LOCAL_ERROR = "Vietinis modelis sugedo: E2E-7";
const PAID_ANSWER = "Idėja verta dėmesio. Panašių";
const SETTLE_MS = 1200;
const RATE = "10";
/** 1200 input, 512 of them cached, and 320 output tokens, each for 10 € a million. */
const PAID_CALL_COST = "0,0152 €";
const ROUNDED_COST = "0,02 €";
const FREE_RETRY = "Bandyti dar kartą · nemokamai";
const PAID_RETRY = /Bandyti su stipresniu modeliu/;
const capture = await createCamera();

const failLocally = (): never => {
  throw new Error(LOCAL_ERROR);
};

const setCheapModel = async (page: Page, model: string): Promise<void> => {
  await openBlock(page, "Modelis kiekvienam darbui");
  await page.locator("#cheap-model").fill(model);
  await page.locator("#cheap-model").blur();
  await page.waitForTimeout(500);
};

const setUp = async (page: Page, { url, ai }: Stack): Promise<void> => {
  await page.goto(url);
  await configureProvider(page, { url, aiUrl: ai.url, model: "fake-model" });
  // Amber must start nothing here, so that each request in the count comes from a press.
  await setLevel(page, url, "Išjungta");
  await setCheapModel(page, "second-model");
  await page.getByText(/Kainų lentelėje nėra: fake-model, second-model/).waitFor();
  await button(page, "Pridėti į kainų lentelę").click();
  const form = page.locator("form").filter({ hasText: "fake-model" });
  for (const input of await form.locator("input").all()) await input.fill(RATE);
  await form.locator("button").click();
  await page.waitForTimeout(500);
  await page.reload();
  await page.getByText(/Kainų lentelėje nėra: second-model\./).waitFor();
  check("Settings offer to add a model that has no price", true);
  await setCheapModel(page, "");
  await page.goto(url);
  await createIdeaNamed(page, TITLE, "Aprašymas.");
};

/** Every entry that is not local cost money or could have. */
const readPaidLog = async (page: Page): Promise<string[]> =>
  (await readDebugEntries(page)).filter(({ tier }) => tier !== "local").map(({ model }) => model);

const checkNothingPaid = async (page: Page, stack: Stack, name: string): Promise<void> => {
  await page.waitForTimeout(SETTLE_MS);
  const paid = await readPaidLog(page);
  check(
    `${name}: no paid request and no paid debug entry`,
    stack.ai.requests.length === 0 && paid.length === 0,
    `${stack.ai.requests.length} requests, ${paid.length} entries`,
  );
};

const openDiscussion = async (page: Page, { url }: Stack): Promise<void> => {
  await page.goto(url);
  await openIdea(page, TITLE);
  await openTab(page, "Aptarimas");
};

const failWithLocalTier = async (page: Page, stack: Stack, local: FakeLocal): Promise<void> => {
  local.answer = failLocally;
  await setTier(page, stack.url, { work: "Idėjos aptarimas", tier: "Lokalus" });
  await openDiscussion(page, stack);
  const start = button(page, "Gauti Amber nuomonę");
  check("the button says that the work is free", (await start.innerText()).endsWith("nemokamai"));
  await start.click();
  const alert = page.getByRole("alert").filter({ hasText: /Idėjos aptarimas: nepavyko/ });
  await alert.waitFor();
  check("the real error shows", (await alert.textContent())?.includes(LOCAL_ERROR) ?? false);
  const retry = alert.getByRole("button", { name: FREE_RETRY });
  const escalate = alert.getByRole("button", { name: PAID_RETRY });
  const offer = await escalate.innerText();
  check(
    "both explicit choices show, the paid one with a rounded price and no model",
    (await retry.isEnabled()) && /· apie\s0,\d\d\s€$/.test(offer) && !offer.includes("fake-model"),
    offer,
  );
  await checkNothingPaid(page, stack, "a failed local job");
  await capture(page, "local-failure");

  await escalate.click();
  const question = page.getByRole("alertdialog");
  const text = (await question.innerText()).replaceAll("\n", " ");
  check("the confirmation names the price", /Kaina: apie 0,\d\d €\./.test(text), text);
  await capture(page, "confirm-paid");
  await question.getByRole("button", { name: "Atšaukti" }).click();
  await checkNothingPaid(page, stack, "a refused confirmation");

  await escalate.click();
  await question.getByRole("button", { name: "Bandyti" }).click();
  await page.getByText(PAID_ANSWER).first().waitFor();
  // The debug entry is written after the answer shows, and a second request would come late too.
  await page.waitForTimeout(SETTLE_MS);
  const paid = await readPaidLog(page);
  check(
    "one confirmation is one paid request",
    stack.ai.requests.length === 1 && paid.join() === "fake-model",
    paid.join(),
  );
};

const failInternalJob = async (page: Page, stack: Stack, local: FakeLocal): Promise<void> => {
  await openInternals(page, stack.url, "Vidinis kontekstas");
  const start = button(page, "Generuoti · Terminų rinkimas");
  const label = await routeOf(start);
  check(
    "the advanced label names the tier, the model and 0 €",
    /Auto: Lokalus Qwen3\.5 .* · 0 €/.test(label),
    label,
  );
  const sent = stack.ai.requests.length;
  await start.click();
  const alert = page.getByRole("alert").filter({ hasText: "Terminų rinkimas: nepavyko" });
  await alert.waitFor();
  await page.waitForTimeout(SETTLE_MS);
  check("auto: a failed local job sends nothing", stack.ai.requests.length === sent);
  check(
    "auto: a stronger model waits for a press",
    await alert.getByRole("button", { name: PAID_RETRY }).isEnabled(),
  );

  local.answer = () => "tai ne JSON";
  await alert.getByRole("button", { name: FREE_RETRY }).click();
  await alert.getByText("netinkamu formatu").waitFor();
  check("auto: an unreadable local answer also stops", stack.ai.requests.length === sent);

  local.answer = () => ({ notes: [] });
  await alert.getByRole("button", { name: FREE_RETRY }).click();
  await page.getByText("Terminų rinkimas baigtas: naujų terminų nerasta").first().waitFor();
  check("an empty result has a completion message", stack.ai.requests.length === sent);
  local.answer = usualAnswer;
  await page.locator("summary", { hasText: "Darbų žurnalas" }).click();
  const log = page.locator("li", { hasText: "Atsako laikas" });
  await log.first().waitFor();
  check(
    "the job log keeps the local tries and the one paid request apart",
    (await log.filter({ hasText: "custom /" }).count()) === 1 &&
      (await log.filter({ hasText: "Lokalus · local /" }).count()) > 0,
  );
};

const costOnCard = (page: Page) =>
  page.locator("[data-column-pager]").getByRole("button", { name: /^(iki )?\d+,\d\d €$/ });

const readSpending = async (page: Page, url: string) => {
  await page.goto(`${url}/settings/ai`);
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
    detail: detail.replace(`${TITLE} · `, "").trim(),
    stats: stats.trim(),
    perDecision: perDecision.replaceAll("\n", " "),
    statsText: await block.innerText(),
  };
};

/** The cheap model has no price. The card stays short, and the settings tell what is missing. */
const compareTotals = async (page: Page, stack: Stack): Promise<void> => {
  const { url } = stack;
  await setTier(page, url, { work: "Atsakymas apie idėją", tier: "Pigus" });
  await setCheapModel(page, "second-model");
  await openDiscussion(page, stack);
  await sendMessage(page, "O kiek tai kainuos?");
  const start = button(page, "Gauti atsakymą");
  check("a model without a price says so", (await start.innerText()).includes("kaina nežinoma"));
  await start.click();
  await page.getByText(PAID_ANSWER).nth(1).waitFor();
  await addQuestionByHand(page, "Kas moka?");
  await decideByHand(page, "Kas moka?", "Moka klientas.");
  await closeIdea(page);
  const card = await costOnCard(page).innerText();
  check(
    "the card shows one rounded number and nothing about unknown parts",
    card === ROUNDED_COST,
    card,
  );

  const { detail, stats, perDecision, statsText } = await readSpending(page, url);
  const expected = `${PAID_CALL_COST} + 1 nežinoma kaina`;
  check(
    "the settings show the same known sum and the unknown count, also for the idea",
    [detail, stats].every((total) => total === expected),
    [detail, stats].join(" | "),
  );
  check(
    "cost per decision is a partial number",
    perDecision.includes(`dalinė suma ${PAID_CALL_COST} + nežinoma (1 sprendimas)`),
    perDecision,
  );
  check(
    "the settings show the accuracy as a number and no question mark",
    /prognozės paklaida · [\d,]+ € \(\d+\)/.test(statsText) && !statsText.includes("?"),
    statsText.split("\n").find((line) => line.includes("paklaida")),
  );
  const note = page.getByRole("note").filter({ hasText: "Suma nepilna: 1 darbo kaina nežinoma" });
  check(
    "the unknown cost is one note with a way to fix it",
    (await note.count()) === 1 && (await note.getByRole("button").count()) === 1,
  );
  await capture(page, "stats-costs");
};

const useFreeModel = async (page: Page, stack: Stack): Promise<void> => {
  const { url, ai } = stack;
  await page.goto(`${url}/settings/ai`);
  await openModelList(page);
  await button(page, FREE_MODEL).click();
  await setTier(page, url, { work: "Atsakymas apie idėją", tier: "Pagrindinis" });
  await openDiscussion(page, stack);
  await sendMessage(page, "Ar bus nemokama?");
  const label = await button(page, "Gauti atsakymą").innerText();
  check("a :free model is estimated as free", label.endsWith("nemokamai"), label);
  const sent = ai.requests.length;
  await askAmber(page);
  await page.getByText(PAID_ANSWER).nth(2).waitFor();
  const [entry] = await readDebugEntries(page);
  check(
    "a :free model is logged as 0 €",
    ai.requests.length === sent + 1 && entry?.model === FREE_MODEL && entry.cost === 0,
    `${entry?.model} ${entry?.cost}`,
  );
  await closeIdea(page);
  const after = await costOnCard(page).innerText();
  check("a :free model adds nothing to the total", after === ROUNDED_COST, after);
};

await runWithStack({ name: "cost-promise", portOffset: 8, hasRelay: false }, async (stack) => {
  const { context, page } = await newDevice(stack.browser, "cost-promise");
  const local = await installFakeLocal(context);
  await setUp(page, stack);
  await failWithLocalTier(page, stack, local);
  await failInternalJob(page, stack, local);
  await compareTotals(page, stack);
  await useFreeModel(page, stack);
});
