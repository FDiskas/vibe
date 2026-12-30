/** Proves that a technology reaches the export only after the user accepts it. */
import type { Page } from "playwright";
import { check, createCamera, newDevice, PHONE } from "./harness";
import {
  button,
  chooseAction,
  configureProvider,
  createIdeaNamed,
  openIdea as openByTitle,
  openInternals,
  setStatus,
  statusButton,
} from "./page-actions";
import { runWithStack, type Stack } from "./stack";
import { openTab, option, primary, step } from "./wizard-actions";

const NOT_CHOSEN = "Technologijos nepasirinktos";
const EXPORT_HEADING = "Pasirinktos technologijos";
const LONG_LINK = `https://example.com/${"labai-ilgas-kelias/".repeat(12)}`;
const OWN_SERVER = "Savas serveris Vilniuje";
const ANALYSIS = "Analizė ir technologijos";
const capture = await createCamera();

const recommend = (area: string, choice: string, alternative: string) => ({
  area,
  choice,
  alternatives: [{ name: alternative, tradeOff: `${alternative} turi daugiau galimybių` }],
  tradeOff: `${choice} paprasčiau prižiūrėti`,
  sources: [LONG_LINK],
});
const FIRST = [
  recommend("stack", "React 19 su Vite", "Svelte 5"),
  recommend("storage-sync", "Evolu 8", "Supabase"),
  recommend("hosting", "Hetzner VPS", "Fly.io"),
];
const VARIANT = [recommend("stack", "SolidJS", "Vue 3"), recommend("hosting", "Netlify", "Render")];

const analysisWith = (technology: object): string =>
  JSON.stringify({
    report: "Įgyvendinti galima.",
    blockers: [],
    missingFromDescription: [],
    correctedDescription: null,
    technology: { named: [], recommendation: [], ...technology },
  });

const areas = (page: Page) => page.locator("[data-technology-area]");
const area = (page: Page, name: string) => page.locator(`[data-technology-area="${name}"]`);
const suggested = (page: Page) => page.locator('[data-question-status="suggested"]');
const openMore = (page: Page): Promise<void> =>
  page.locator("summary", { hasText: "Daugiau galimybių" }).click();
const openAnalysis = async (page: Page): Promise<void> => {
  await chooseAction(page, ANALYSIS);
  await step(page, "analysis").waitFor();
};

const openIdea = async (page: Page, { url }: Stack, title: string, text: string) => {
  await page.goto(url);
  await createIdeaNamed(page, title, text);
  await openByTitle(page, title);
  await setStatus(page, "Paruošta");
};

/** Opens the export step and reads its preview and its warnings. */
const readExport = async (page: Page, name?: string) => {
  await chooseAction(page, "Eksportuoti");
  await step(page, "export").waitFor();
  const text = await page.getByTestId("export-preview").innerText();
  const notes = await page.getByText(NOT_CHOSEN).count();
  const canCopy = await button(page, /^Kopijuoti/).isEnabled();
  if (name) await capture(page, name);
  return { text, notes, canCopy };
};

const checkPhone = async (page: Page, name: string): Promise<void> => {
  const original = page.viewportSize()!;
  await page.setViewportSize(PHONE);
  const overflow = await page
    .locator("[data-idea-content]")
    .evaluate((view) => view.scrollWidth - view.clientWidth);
  check(`${name}: nothing is wider than a phone`, overflow <= 0, `${overflow}px`);
  await page.setViewportSize(original);
};

const recommendAndReject = async (page: Page, { ai }: Stack): Promise<void> => {
  const before = await readExport(page, "technology-export-note");
  check("an export without technologies shows one note", before.notes === 1, before.notes);
  check("an export without technologies still works", before.canCopy);
  await page.getByRole("button", { name: "Pasirinkti technologijas" }).click();
  await step(page, "analysis").waitFor();
  const label = await primary(page).innerText();
  check(
    "the main button names the price, and no model",
    label.startsWith("Patikrinti įgyvendinamumą · ") && !label.includes("fake-model"),
    label,
  );
  ai.nextAnswer = analysisWith({ recommendation: FIRST });
  await primary(page).click();
  await areas(page).nth(2).waitFor();
  check(
    "the findings stand in cards before the technologies",
    await page
      .getByRole("region", { name: "Išvados" })
      .getByText("Įgyvendinti galima.")
      .isVisible(),
  );
  const checked = await areas(page)
    .locator("label", { has: page.locator(":checked") })
    .allInnerTexts();
  check(
    "each area has its recommendation selected and marked",
    checked.length === 3 && checked.every((text) => text.includes("Rekomenduojama")),
    checked.length,
  );
  await capture(page, "technology-recommendation");
  await checkPhone(page, "recommendation");
  check("a proposal is not in the export", (await readExport(page)).text === before.text);

  await openAnalysis(page);
  for (const card of await option(page, "Nereikia").all()) await card.click();
  await primary(page).click();
  await step(page, "analysis").waitFor({ state: "detached" });
  const rejected = await readExport(page);
  check(
    "a rejected recommendation changes no export",
    rejected.text === before.text && rejected.notes === 1,
  );
  await openTab(page, "Visa idėja");
  check(
    "a rejected recommendation adds no decision",
    (await page.locator("[data-decision]").count()) === 0,
  );
  await openAnalysis(page);
  await openMore(page);
  await button(page, "Grąžinti atmestas technologijas (3)").click();
  await areas(page).nth(2).waitFor();
  check("the rejected recommendation can come back", true);
};

const chooseAndAccept = async (page: Page, { ai }: Stack): Promise<void> => {
  ai.nextAnswer = JSON.stringify({ named: [], recommendation: VARIANT });
  await button(page, /^Siūlyti kitas technologijas/).click();
  await page.getByText("SolidJS", { exact: true }).waitFor();
  check(
    "another variant replaces only the areas that it names",
    (await areas(page).count()) === 3 &&
      (await area(page, "storage-sync").innerText()).includes("Evolu 8"),
  );
  check(
    "the variant knows what was proposed",
    Boolean(ai.requests.at(-1)?.user.includes("React 19 su Vite")),
  );
  await area(page, "stack").locator("label", { hasText: "Vue 3" }).click();
  await area(page, "hosting").locator("label", { hasText: "Kitaip" }).click();
  check("an own choice needs its text", await primary(page).isDisabled());
  await page.getByLabel("Jūsų pasirinkimas").fill(OWN_SERVER);
  await capture(page, "technology-own-choice");
  await primary(page).click();
  await step(page, "analysis").waitFor({ state: "detached" });
  const exported = await readExport(page, "technology-export");
  check(
    "the export has exactly the selected technologies",
    [EXPORT_HEADING, "Vue 3", "Evolu 8", OWN_SERVER].every((text) =>
      exported.text.includes(text),
    ) && !/React|Solid|Netlify|Render|Hetzner|Supabase/.test(exported.text),
    exported.text,
  );
  check("the note is gone after a decision", exported.notes === 0);

  await page.getByRole("button", { name: "Patvirtinti aprašymą" }).click();
  await primary(page).click();
  await page.getByRole("heading", { name: "Ar aprašymas tikslus?" }).waitFor();
  const precise = await step(page, "description").innerText();
  check(
    "the precise description has exactly the selected technologies",
    precise.includes("Vue 3") && precise.includes(OWN_SERVER) && !/Solid|Netlify/.test(precise),
  );
  await primary(page).click();
  await step(page, "description").waitFor({ state: "detached" });
  const { text } = await readExport(page);
  check("the export names them once", text.split(EXPORT_HEADING).length === 2);
};

const showDecision = async (page: Page): Promise<void> => {
  await openTab(page, "Visa idėja");
  const decision = page.locator("[data-decision]").filter({ hasText: "Vue 3" });
  await decision.waitFor();
  check(
    "the decision tells its reason once",
    (await decision.innerText()).split("Priežastis:").length === 2,
    await decision.innerText(),
  );
  await capture(page, "technology-decision");
  await checkPhone(page, "decision");
  await decision.getByRole("button", { name: "Keisti" }).click();
  await step(page, "question:").waitFor();
  check(
    "a change shows the same options again, with the current one marked",
    (await option(page, "Vue 3").getByText("Dabartinis").isVisible()) &&
      (await option(page, "SolidJS").getByText("Rekomenduojama").isVisible()),
  );
};

const checkLogs = async (page: Page, { url }: Stack): Promise<void> => {
  await openInternals(page, url, "Darbų žurnalas");
  await page.getByText("Technologijų rekomendacija", { exact: true }).last().waitFor();
  check(
    "the job log has the analysis too",
    await page.getByText("Įgyvendinamumo analizė", { exact: true }).last().isVisible(),
  );
};

/** Only an accepted question moves the idea. */
const decideOnSuggestion = async (page: Page): Promise<void> => {
  await suggested(page).getByRole("button", { name: "Atmesti" }).click();
  await suggested(page).waitFor({ state: "detached" });
  check("a rejected question changes nothing", await statusButton(page, "Paruošta").isVisible());
  await page
    .locator("[data-sonner-toast]", { hasText: "Klausimas atmestas" })
    .getByRole("button", { name: "Atšaukti" })
    .click();
  await suggested(page).getByRole("button", { name: "Priimti klausimą" }).click();
  await statusButton(page, "Klausimai").waitFor();
  await openTab(page, "Žingsnis");
  await page.locator("#wizard-step-title", { hasText: "Supabase" }).waitFor();
  check(
    "an accepted question moves the idea to Klausimai with its proposed answer",
    await option(page, "Evolu 8").first().isVisible(),
  );
  await capture(page, "technology-question");
};

const verifyNamed = async (page: Page, stack: Stack): Promise<void> => {
  const named = {
    area: "storage-sync",
    name: "Supabase",
    finding: "Tinka: nemokamas planas pakankamas.",
    isBlocker: false,
    replacement: null,
    sources: [],
  };
  await openIdea(page, stack, "Su technologija", "Duomenys saugomi Supabase.");
  stack.ai.nextAnswer = analysisWith({
    named: [named],
    recommendation: [recommend("storage-sync", "Firebase", "Evolu")],
  });
  await openAnalysis(page);
  await primary(page).click();
  await page.getByText("Patikrintos jūsų pasirinktos technologijos").waitFor();
  check("a named technology is checked and gets no replacement", (await areas(page).count()) === 0);
  await capture(page, "technology-verified");
  check("a named technology needs no note", (await readExport(page)).notes === 0);

  stack.ai.nextAnswer = JSON.stringify({
    named: [{ ...named, isBlocker: true, finding: "Neveikia be tinklo.", replacement: "Evolu 8" }],
    recommendation: [],
  });
  await openAnalysis(page);
  await openMore(page);
  await button(page, /^Siūlyti kitas technologijas/).click();
  await suggested(page).getByText("Kuo pakeisti „Supabase“?").waitFor();
  check(
    "a blocker only suggests a question and the idea stays in Paruošta",
    (await suggested(page).count()) === 1 && (await statusButton(page, "Paruošta").isVisible()),
  );
  await capture(page, "technology-blocker");
  await decideOnSuggestion(page);
};

const options = { name: "technology", portOffset: 13, hasRelay: false };
await runWithStack(options, async (stack) => {
  const { page } = await newDevice(stack.browser, "technology");
  await page.goto(stack.url);
  await configureProvider(page, { url: stack.url, aiUrl: stack.ai.url, model: "fake-model" });
  await openIdea(page, stack, "Be technologijų", "Programėlė sudaro bėgimo planą.");
  await recommendAndReject(page, stack);
  await chooseAndAccept(page, stack);
  await showDecision(page);
  await checkLogs(page, stack);
  await verifyNamed(page, stack);
});
