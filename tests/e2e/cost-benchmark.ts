/**
 * Measures the price of one idea with ten decisions, and proves that the app keeps exactly the
 * price that the tokens of each request make.
 */
import { encode } from "gpt-tokenizer/encoding/o200k_base";
import type { Page } from "playwright";
import type { TokenCount } from "./fake-ai";
import { check, newDevice } from "./harness";
import {
  askAmber,
  button,
  chooseAction,
  configureProvider,
  createIdeaNamed,
  decideByHand,
  openAdvancedSettings,
  openIdea,
  openInternals,
  setLevel,
} from "./page-actions";
import { runWithStack, type Stack } from "./stack";
import { openTab, step } from "./wizard-actions";

const TITLE = "Laiko rezervacija";
const DECISIONS: ReadonlyArray<readonly [title: string, decision: string]> = [
  ["Kas gali rezervuoti laiką?", "Rezervuoja tik registruoti nariai."],
  ["Kiek laiko galioja rezervacija?", "Rezervacija galioja 30 minučių."],
  ["Kada galima atšaukti?", "Atšaukti galima likus bent valandai."],
  ["Kaip priminti?", "Likus dienai siunčiamas el. laiškas."],
  ["Ką daryti, jei vėluoja?", "Vėluojant 15 minučių vieta atlaisvinama."],
  ["Kaip elgtis sutapus laikams?", "Sutapus laikams laimi pirma patvirtinta rezervacija."],
  ["Kokia laiko juosta?", "Laikas rodomas pagal Vilniaus laiko juostą."],
  ["Kas mato vardus?", "Vardus mato tik administratorius."],
  ["Ar leidžiama keisti laiką?", "Laiką keisti galima kartą."],
  ["Ką rodyti, jei nėra vietų?", "Nesant vietų rodoma artimiausia laisva diena."],
];
/** Euros for a million tokens: input, cached input and output. */
const RATES = { input: 0.675, cached: 0.0675, output: 4.05 };
const OTHER_RATE = "999";
const TOKENS_PER_RATE = 1e6;
const SAVE_MS = 500;

interface Call extends TokenCount {
  readonly task: string;
}
const calls: Call[] = [];

const priceOf = ({ input, output }: TokenCount): number =>
  (input * RATES.input + output * RATES.output) / TOKENS_PER_RATE;
const totalPrice = (): number => calls.reduce((sum, call) => sum + priceOf(call), 0);
const sumOf = (group: ReadonlyArray<Call>, key: "input" | "output"): number =>
  group.reduce((sum, call) => sum + call[key], 0);

/** The advanced settings show an exact amount in this form. */
const exactEuro = (amount: number): string =>
  `${amount.toLocaleString("lt-LT", { minimumFractionDigits: 2, maximumFractionDigits: 6 })} €`;

const openRates = async (page: Page, url: string) => {
  await page.goto(`${url}/settings/ai`);
  await openAdvancedSettings(page);
  await page.locator("summary", { hasText: "Tarifai" }).click();
  return page.locator("form").filter({ hasText: "Išsaugoti tarifus" }).first();
};

const saveRates = async (page: Page, url: string, rates: ReadonlyArray<string>): Promise<void> => {
  const form = await openRates(page, url);
  for (const [index, rate] of rates.entries()) await form.locator("input").nth(index).fill(rate);
  await form.locator("button").click();
  await page.waitForTimeout(SAVE_MS);
};

const readTotal = async (page: Page, url: string): Promise<string> => {
  await page.goto(`${url}/settings/ai`);
  await openAdvancedSettings(page);
  const block = page
    .locator("[data-slot=card]")
    .filter({ hasText: "Visų idėjų DI išlaidos" })
    .last();
  return (await block.locator("p").first().innerText()).trim();
};

/** The price of each request, as the job log of the idea shows it. */
const readLoggedPrices = async (page: Page, url: string): Promise<string[]> => {
  await openInternals(page, url, "Darbų žurnalas");
  const lines = page.getByText(/· bandymas \d+/);
  await lines.nth(calls.length - 1).waitFor();
  return (await lines.allInnerTexts()).map((line) => line.split(" · ").at(-1)!.trim());
};

const decideEverything = async (page: Page): Promise<void> => {
  for (const [index, [title, decision]] of DECISIONS.entries()) {
    if (index === 0) await button(page, "Gauti pirmą klausimą").click();
    else await chooseAction(page, "Ieškoti dar vieno klausimo");
    await decideByHand(page, title, decision);
    await step(page, "description").waitFor();
  }
};

const buildIdea = async (page: Page, { url, ai }: Stack): Promise<void> => {
  await page.goto(url);
  await createIdeaNamed(page, TITLE, "Klientai rezervuoja laiką internetu.");
  await openIdea(page, TITLE);
  await askAmber(page);
  await page.getByText("Idėja verta dėmesio. Panašių").waitFor();
  await openTab(page, "Žingsnis");
  await decideEverything(page);
  await chooseAction(page, "Tikrinti prieštaravimus");
  await openTab(page, "Žingsnis");
  await step(page, "description").waitFor();
  await button(page, "Paruošti aprašymą").click();
  await button(page, "Patvirtinti").click();
  await step(page, "analysis").waitFor();
  const request = ai.requests.find(({ task }) => task === "precise_description");
  check(
    "the precise description gets all ten decisions",
    DECISIONS.every(([, decision]) => request?.user.includes(decision)),
  );
};

const checkPrices = async (page: Page, { url }: Stack): Promise<void> => {
  const logged = (await readLoggedPrices(page, url)).toSorted();
  const expected = calls.map((call) => exactEuro(priceOf(call))).toSorted();
  check(
    "the job log keeps the price of each request",
    logged.join() === expected.join(),
    `${logged.join(" | ")} expected ${expected.join(" | ")}`,
  );
  const total = exactEuro(totalPrice());
  const shown = await readTotal(page, url);
  check("the settings show their sum", shown === total, `${shown} expected ${total}`);
  await saveRates(page, url, [OTHER_RATE]);
  const later = await readTotal(page, url);
  check("a new rate does not change old prices", later === total, later);
};

const report = (): void => {
  const groups = [...Map.groupBy(calls, ({ task }) => task), ["TOTAL", calls] as const];
  console.table(
    groups.map(([task, group]) => ({
      task,
      calls: group.length,
      input: sumOf(group, "input"),
      output: sumOf(group, "output"),
      price: exactEuro(group.reduce((sum, call) => sum + priceOf(call), 0)),
    })),
  );
};

await runWithStack({ name: "benchmark", portOffset: 32, hasRelay: false }, async (stack) => {
  const { ai, browser, url } = stack;
  ai.countTokens = (task, prompt, answer) => {
    const count = { input: encode(prompt).length, output: encode(answer).length };
    calls.push({ task, ...count });
    return count;
  };
  ai.questionTitles = DECISIONS.map(([title]) => title);
  const { page } = await newDevice(browser, "benchmark");
  await page.goto(url);
  await configureProvider(page, { url, aiUrl: ai.url, model: "fake-model" });
  // Only presses may start requests, or two runs could not be compared.
  await setLevel(page, url, "Išjungta");
  await saveRates(page, url, Object.values(RATES).map(String));
  await buildIdea(page, stack);
  await checkPrices(page, stack);
  report();
});
