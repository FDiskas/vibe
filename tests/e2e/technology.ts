/** Proves that a technology reaches the export only after the user accepts it. */
import type { Page } from "playwright";
import { check, createCamera, newDevice, PHONE } from "./harness";
import {
  button,
  chooseAction,
  chooseTier,
  configureProvider,
  createIdeaNamed,
  MORE_ACTIONS,
  openFold,
  setStatus,
  statusButton,
} from "./page-actions";
import { runWithStack, type Stack } from "./stack";

const NOT_CHOSEN = "Technologijos nepasirinktos";
const EXPORT_HEADING = "Pasirinktos technologijos";
const LONG_LINK = `https://example.com/${"labai-ilgas-kelias/".repeat(12)}`;
const ANALYZE = "Patikrinti prieš eksportą";
const capture = await createCamera();

const recommend = (area: string, choice: string, alternative: string) => ({
  area,
  choice,
  alternatives: [alternative],
  tradeOff: `${choice} paprasčiau prižiūrėti, bet ${alternative} turi daugiau galimybių.`,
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

const items = (page: Page, state: string) => page.locator(`[data-technology-state="${state}"]`);
const suggested = (page: Page) => page.locator('[data-question-status="suggested"]');
const openRunAgain = (page: Page): Promise<void> =>
  page.locator("summary", { hasText: "Tikrinti iš naujo" }).click();

const openIdea = async (page: Page, { url }: Stack, title: string, text: string) => {
  await page.goto(url);
  await createIdeaNamed(page, title, text);
  await page.getByRole("link", { name: title }).click();
  await setStatus(page, "Paruošta");
};

/** Opens the export, reads the preview and the notes, and closes it again. */
const readExport = async (page: Page, name?: string) => {
  await button(page, "Eksportuoti").click();
  const preview = page.getByTestId("export-preview");
  await preview.waitFor();
  const text = await preview.innerText();
  const notes = await page.getByText(NOT_CHOSEN, { exact: true }).count();
  const canCopy = await button(page, "Kopijuoti").isEnabled();
  if (name) await capture(page, name);
  await page.keyboard.press("Escape");
  await preview.waitFor({ state: "detached" });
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

  await button(page, MORE_ACTIONS).click();
  const label = await page.getByRole("menuitem", { name: ANALYZE }).innerText();
  await page.keyboard.press("Escape");
  await page.getByRole("menu").waitFor({ state: "detached" });
  check(
    "the action names the tier, the model and the price",
    /Pagrindinis fake-model · /.test(label),
    label,
  );
  ai.nextAnswer = analysisWith({ recommendation: FIRST });
  await chooseAction(page, ANALYZE);
  await items(page, "pending").nth(2).waitFor();
  const product = page.getByRole("region", { name: "Produkto išvados" });
  const technology = page.getByRole("region", { name: "Technologijos" });
  check(
    "product findings and technologies are separate sections",
    (await product.getByText("Įgyvendinti galima.").isVisible()) &&
      (await technology.locator("[data-technology-state]").count()) === 3,
  );
  await capture(page, "technology-recommendation");
  await checkPhone(page, "recommendation");
  check("a proposal is not in the export", (await readExport(page)).text === before.text);

  await button(page, "Atmesti visas").click();
  await items(page, "pending").first().waitFor({ state: "detached" });
  const rejected = await readExport(page);
  check(
    "a rejected recommendation changes no export",
    rejected.text === before.text && rejected.notes === 1,
  );
  check(
    "a rejected recommendation adds no decision",
    (await page.locator("[data-question-status]").count()) === 0,
  );
  await page.getByRole("button", { name: "Atšaukti", exact: true }).click();
  await items(page, "pending").nth(2).waitFor();
  check("an undo brings the recommendation back", true);
};

const editAndAccept = async (page: Page, { ai }: Stack): Promise<void> => {
  const storage = page.locator('[data-technology-area="storage-sync"]');
  await storage.getByRole("button", { name: "Redaguoti" }).click();
  await storage.getByLabel("Pasirinkimas").fill("Evolu 8 su savo tarpininku");
  await capture(page, "technology-edit");
  await storage.getByRole("button", { name: "Išsaugoti" }).click();
  await storage.getByRole("button", { name: "Priimti" }).click();
  await items(page, "accepted").waitFor();

  ai.nextAnswer = JSON.stringify({ named: [], recommendation: VARIANT });
  await openRunAgain(page);
  await chooseTier(page, "Siūlyti kitą variantą", "Pigus");
  await button(page, /^Siūlyti kitą variantą/).click();
  await page.getByText("SolidJS", { exact: true }).waitFor();
  check(
    "another variant replaces only what still waits",
    (await items(page, "pending").count()) === 2 &&
      (await items(page, "accepted").innerText()).includes("Evolu 8 su savo tarpininku"),
  );
  check(
    "the variant knows what was proposed",
    Boolean(ai.requests.at(-1)?.user.includes("React 19 su Vite")),
  );
  const exported = await readExport(page, "technology-export");
  check(
    "the export has exactly the accepted technology",
    exported.text.includes(EXPORT_HEADING) &&
      exported.text.includes("Evolu 8 su savo tarpininku") &&
      !/React|Solid|Netlify|Hetzner|Supabase/.test(exported.text),
    exported.text,
  );
  check("the note is gone after a decision", exported.notes === 0);
  await capture(page, "technology-accepted");

  await chooseAction(page, "Paruošti tikslų aprašymą");
  await button(page, "Patvirtinti").waitFor();
  const precise = await page
    .locator("[data-slot=card]", { hasText: "Paruoštas tikslus aprašymas" })
    .innerText();
  check(
    "the precise description has exactly the accepted technology",
    precise.includes("Evolu 8 su savo tarpininku") && !/Solid|Netlify/.test(precise),
  );
  await button(page, "Patvirtinti").click();
  await page.getByText("Aprašymas patvirtintas ir atitinka").waitFor();
  const { text } = await readExport(page);
  check("the export names it once", text.split(EXPORT_HEADING).length === 2);
};

const showDecision = async (page: Page): Promise<void> => {
  const decision = page.locator('[data-question-status="resolved"]');
  await decision.getByRole("button").first().click();
  await decision.getByText(/Priežastis: Evolu 8 paprasčiau/).waitFor();
  check(
    "the decision has the ADR mark and its reason",
    await decision.getByText("ADR", { exact: true }).isVisible(),
  );
  await capture(page, "technology-decision");
  await checkPhone(page, "decision");
};

const askAboutRejected = async (page: Page): Promise<void> => {
  await page
    .locator('[data-technology-area="hosting"]')
    .first()
    .getByRole("button", { name: "Atmesti" })
    .click();
  await page.locator("summary", { hasText: "Atmestos technologijos: 1" }).click();
  await button(page, "Paversti klausimu").click();
  await capture(page, "technology-to-question");
  await page.getByRole("alertdialog").getByRole("button", { name: "Atšaukti" }).click();
  await page.getByRole("alertdialog").waitFor({ state: "detached" });
  check("without a confirmation nothing moves", (await items(page, "rejected").count()) === 1);
  await button(page, "Paversti klausimu").click();
  await button(page, "Sukurti klausimą").click();
  await page.locator('[data-question-status="open"]').waitFor();
  await statusButton(page, "Klausimai").waitFor();
  check("a confirmed question returns the idea to Klausimai", true);
};

const checkLogs = async (page: Page): Promise<void> => {
  await openFold(page, "DI darbų žurnalas");
  const log = page.locator("[data-fold=logs]");
  await log.getByText("Technologijų rekomendacija").first().waitFor();
  check(
    "the job log has the analysis too",
    await log.getByText("Įgyvendinamumo analizė").first().isVisible(),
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
  const question = page.locator('[data-question-status="open"]');
  check(
    "an accepted question moves the idea to Klausimai with its proposed answer",
    (await question.count()) === 1 && (await question.getByText("Evolu 8").isVisible()),
  );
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
  await chooseAction(page, ANALYZE);
  await page.getByText("Patikrintos jūsų pasirinktos technologijos").waitFor();
  check(
    "a named technology is checked and gets no replacement",
    (await page.locator("[data-technology-state]").count()) === 0,
  );
  check("a named technology needs no note", (await readExport(page)).notes === 0);
  await capture(page, "technology-verified");

  stack.ai.nextAnswer = JSON.stringify({
    named: [{ ...named, isBlocker: true, finding: "Neveikia be tinklo.", replacement: "Evolu 8" }],
    recommendation: [],
  });
  await openRunAgain(page);
  await button(page, /^Siūlyti technologijas/).click();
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
  await editAndAccept(page, stack);
  await showDecision(page);
  await askAboutRejected(page);
  await checkLogs(page);
  await verifyNamed(page, stack);
});
