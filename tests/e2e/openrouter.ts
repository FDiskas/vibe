/** Proves the OpenRouter catalog, its prices and the real charges, also without a connection. */
import type { Page } from "playwright";
import { ENDPOINT, installFakeOpenRouter, QWEN, type FakeOpenRouter } from "./fake-openrouter";
import { check, createCamera, newDevice, PHONE } from "./harness";
import {
  askAmber,
  button,
  createIdeaNamed,
  openAdvancedSettings,
  openIdea,
  openInternals,
  openModelList,
  setLevel,
  setTier,
} from "./page-actions";
import { runWithStack, type Stack } from "./stack";
import { openTab } from "./wizard-actions";

const TITLE = "OpenRouter kaina";
const PAID_ANSWER = "Idėja verta dėmesio. Panašių";
const ROUNDED_COST = "0,02 €";
const DAY_MS = 24 * 60 * 60 * 1000;
const FIRST_COST = 0.0123;
const SECOND_COST = 0.0045;
/** The recorded rate of the ECB: 1.0662 dollars for a euro. */
const EUR_PER_USD = 1 / 1.0662;
const MANUAL_RATE = "0.5";
const capture = await createCamera();

/** Numbers of the app have no-break spaces, which nobody can see in a failed check. */
const plain = (text: string): string => text.replace(/\s+/g, " ").trim();

const euros = (amount: number): string =>
  `${amount.toLocaleString("lt-LT", { minimumFractionDigits: 2, maximumFractionDigits: 6 })} €`;

const chooseOpenRouter = async (page: Page, url: string): Promise<void> => {
  await page.goto(`${url}/settings/ai`);
  await page.locator("#provider").click();
  await page.getByRole("option", { name: "OpenRouter" }).click();
  await page.getByLabel("API raktas").fill("sk-or-e2e-1234567890abcdef");
  await page.getByRole("button", { name: "Įrašyti raktą" }).click();
  await page.getByRole("button", { name: "Modelis", exact: true }).waitFor();
};

const rowOf = (page: Page, id: string) => page.locator(`[data-model-id="${id}"]`);
const searchField = (page: Page) => page.getByLabel("Ieškoti modelio arba įrašyti jo ID");
const priceOfSelected = (page: Page) => page.getByTestId("selected-price").first();

const pickQwen = async (page: Page): Promise<void> => {
  await openModelList(page);
  await rowOf(page, QWEN).waitFor();
  const free = await rowOf(page, "nvidia/nemotron-3.5-super-vl:free").innerText();
  check("a free model has its mark and costs 0 €", free.includes(":free") && free.includes("0 €"));
  await capture(page, "openrouter-picker");
  await searchField(page).fill("qwen4 35b");
  const row = plain(await rowOf(page, QWEN).innerText());
  check("the search leaves one model", (await page.locator("[data-model-id]").count()) === 1);
  check(
    "a row has the name, the id, both prices, the context and the vision mark",
    ["Qwen4 35B A3B", QWEN, "0,06 $ / 1M įvestis", "0,36 $ / 1M išvestis", "1M", "Vaizdai"].every(
      (part) => row.includes(part),
    ),
    row,
  );
  await rowOf(page, QWEN).click();
  await priceOfSelected(page).getByText("0,02-0,06 $ / 1M įvestis").waitFor();
  check(
    "the chosen model shows the range of its providers",
    true,
    plain(await priceOfSelected(page).innerText()),
  );
  await capture(page, "openrouter-selected");
};

const discuss = async (page: Page, router: FakeOpenRouter, cost: number, count: number) => {
  router.cost = cost;
  await askAmber(page);
  await page
    .getByText(PAID_ANSWER)
    .nth(count - 1)
    .waitFor();
};

const readStats = async (page: Page, url: string): Promise<string> => {
  await page.goto(`${url}/settings/ai`);
  await openAdvancedSettings(page);
  const block = page.locator("[data-slot=card]", { hasText: "Visų idėjų DI išlaidos" });
  await block.getByText("ECB").or(block.getByText("įrašytas ranka")).first().waitFor();
  return plain(await block.innerText());
};

const runJobs = async (page: Page, { url }: Stack, router: FakeOpenRouter): Promise<string> => {
  // Amber must start nothing here, so that the sum holds only the two requests of the test.
  await setLevel(page, url, "Išjungta");
  for (const work of ["Idėjos aptarimas", "Atsakymas apie idėją"])
    await setTier(page, url, { work, tier: "Pagrindinis" });
  await page.goto(url);
  await createIdeaNamed(page, TITLE, "Aprašymas.");
  await openIdea(page, TITLE);
  await openTab(page, "Aptarimas");
  const label = plain(await button(page, "Gauti Amber nuomonę").innerText());
  check("the button shows a rounded price and no model", label.endsWith("· iki 0,01 €"), label);
  await discuss(page, router, FIRST_COST, 1);
  await discuss(page, router, SECOND_COST, 2);

  await openInternals(page, url, "Darbų žurnalas");
  const entry = page.locator("li", { hasText: "Atsako laikas" }).last();
  await entry.locator("summary", { hasText: "Modeliai, žetonai ir tarifai" }).click();
  const log = plain(await entry.innerText());
  check(
    "the job log has the real charge in dollars and euros, the provider and the rate",
    ["0,0123 $", euros(FIRST_COST * EUR_PER_USD), ENDPOINT, "1 USD = 0,9379 €"].every((part) =>
      log.includes(plain(part)),
    ),
    log,
  );
  await capture(page, "openrouter-log", entry);

  const total = plain(euros((FIRST_COST + SECOND_COST) * EUR_PER_USD));
  await page.goto(url);
  await page.getByRole("button", { name: ROUNDED_COST }).waitFor();
  check("the card shows the rounded sum of the charges", true, ROUNDED_COST);
  const stats = await readStats(page, url);
  check(
    "the settings show the exact sum without an unknown part",
    stats.includes(total) && !stats.includes("+ "),
    total,
  );
  check(
    "the settings show the rate and its day",
    stats.includes("1 USD = 0,9379 € · ECB, 2026-12-29"),
  );
  await capture(page, "openrouter-stats");
  return total;
};

/** Makes the saved lists older, as if the app was closed for some days. */
const ageCopies = (page: Page, days: number): Promise<void> =>
  page.evaluate(async (age) => {
    const store = await caches.open("openrouter-catalog-v1");
    for (const request of await store.keys()) {
      const copy = await (await store.match(request))!.json();
      await store.put(request, Response.json({ ...copy, savedAt: copy.savedAt - age }));
    }
  }, days * DAY_MS);

const refreshPrices = async (page: Page, { url }: Stack, router: FakeOpenRouter, total: string) => {
  const requests = router.catalogRequests;
  await page.goto(`${url}/settings/ai`);
  await priceOfSelected(page).getByText("0,02-0,06 $").waitFor();
  check("a fresh copy needs no new download", router.catalogRequests === requests);
  router.priceFactor = 2;
  await ageCopies(page, 2);
  await page.reload();
  await priceOfSelected(page).getByText("0,04-0,12 $ / 1M įvestis").waitFor();
  check("an old catalog renews itself and saves the new price", true);
  check("old jobs keep their totals", (await readStats(page, url)).includes(total));
};

const changeRate = async (page: Page, { url }: Stack): Promise<void> => {
  await page.goto(`${url}/settings/ai`);
  await openAdvancedSettings(page);
  const field = page.getByLabel(/Savas kursas/);
  await field.fill(MANUAL_RATE);
  await field.blur();
  await page.getByText("įrašytas ranka").first().waitFor();
  await capture(page, "openrouter-rate", field);
  const stats = await readStats(page, url);
  check(
    "a manual rate changes the euros and leaves the dollars",
    stats.includes(plain(euros((FIRST_COST + SECOND_COST) * Number(MANUAL_RATE)))) &&
      stats.includes("0,0168 $ · 1 USD = 0,5000 € · įrašytas ranka"),
    stats.slice(0, 200),
  );
};

const workOffline = async (page: Page, { url }: Stack, router: FakeOpenRouter): Promise<void> => {
  router.isReachable = false;
  await page.goto(`${url}/settings/ai`);
  await ageCopies(page, 3);
  await page.reload();
  await openModelList(page);
  await page
    .getByText(/Katalogo atnaujinti nepavyko\. Rodoma kopija, išsaugota prieš 3 dienas/)
    .waitFor();
  await searchField(page).fill("opus");
  await rowOf(page, "anthropic/claude-opus-5.6").click();
  await page
    .getByRole("button", { name: "Modelis", exact: true })
    .getByText("claude-opus-5.6")
    .waitFor();
  check("without a connection the saved catalog works and shows its age", true);
  await priceOfSelected(page).getByText("8,00 $ / 1M įvestis").waitFor();
  check("a model selected offline gets the price of the saved catalog", true);
  await openModelList(page);
  await capture(page, "openrouter-offline");
};

const startWithoutCatalog = async ({ browser, url, ai }: Stack): Promise<void> => {
  const { context, page } = await newDevice(browser, "no-catalog", {
    viewport: PHONE,
    serviceWorkers: "block",
  });
  const router = await installFakeOpenRouter(context, ai);
  router.isReachable = false;
  await chooseOpenRouter(page, url);
  await openModelList(page);
  await page.getByRole("alert").filter({ hasText: "įrašykite modelio ID ranka" }).waitFor();
  await capture(page, "openrouter-no-catalog");
  await searchField(page).fill("maker/typed-model");
  await button(page, "Naudoti „maker/typed-model“").click();
  await page
    .getByRole("button", { name: "Modelis", exact: true })
    .getByText("maker/typed-model")
    .waitFor();
  check("without a catalog a typed model id works, with a clear note", true);
};

await runWithStack({ name: "openrouter", portOffset: 18, hasRelay: false }, async (stack) => {
  // A blocked worker keeps the jobs in the page, where the fake provider can answer them.
  const { context, page } = await newDevice(stack.browser, "openrouter", {
    serviceWorkers: "block",
  });
  const router = await installFakeOpenRouter(context, stack.ai);
  await chooseOpenRouter(page, stack.url);
  await pickQwen(page);
  const total = await runJobs(page, stack, router);
  await refreshPrices(page, stack, router, total);
  await changeRate(page, stack);
  await workOffline(page, stack, router);
  await startWithoutCatalog(stack);
});
