/** Drives one idea by hand from the first note to the verified product, with a backup at the end. */
import path from "node:path";
import type { Page } from "playwright";
import { createImage } from "./create-image";
import { optionsFor, QUESTION_TITLES } from "./fake-ai";
import { check, createCamera, newDevice, outDir } from "./harness";
import {
  button,
  chooseAction,
  chooseTier,
  closeIdea,
  configureProvider,
  openAdvancedSettings,
  openIdea,
  openInternalPart,
  openInternals,
  openPart,
  sendMessage,
  statusButton,
  watchDialog,
} from "./page-actions";
import { runWithStack, type Stack } from "./stack";
import { openTab, option, primary, startIdea, step, waitForQuestion } from "./wizard-actions";

const SECRET_KEY = "sk-e2e-SECRET-1234567890abcdef";
const TITLE = "Laiko rezervacija";
const SLOW_ANSWER_MS = 8000;
const ASK = "Gauti Amber nuomonę";
const ANSWER = "Idėja verta dėmesio. Panašių";
const DECISIONS = QUESTION_TITLES.map((title) => optionsFor(title).options[0]!.decision);
const CONFLICT = {
  statementA: DECISIONS[0],
  labelA: "Q1",
  statementB: DECISIONS[1],
  labelB: "Q2",
  topic: "Kas ir kiek laiko naudojasi rezervacija",
  recommended: "A",
  recommendedReason: "Registracija jau pasirinkta",
};
const capture = await createCamera();
let stack: Stack;

const configureAi = async (page: Page): Promise<void> => {
  const { url, ai } = stack;
  await configureProvider(page, { url, aiUrl: ai.url, model: "fake-model", key: SECRET_KEY });
  await openAdvancedSettings(page);
  await page.getByRole("switch", { name: "Vaizdų supratimas" }).click();
  await button(page, "Tikrinti ryšį").click();
  await page.getByText("Ryšys veikia").waitFor();
  check("4 connection test works with an API key", true);
};

const createIdea = async (page: Page): Promise<void> => {
  await page.goto(stack.url);
  await startIdea(page, "Klientai rezervuoja laiką internetu. Rezervuoti galima be paskyros.");
  await button(page, "Keisti pavadinimą").click();
  await page.getByLabel("Pavadinimas", { exact: true }).fill(TITLE);
  await page.keyboard.press("Enter");
  await openTab(page, "Visa idėja");
  await page
    .locator('input[type="file"]')
    .first()
    .setInputFiles({
      name: "eskizas.png",
      mimeType: "image/png",
      buffer: await createImage(stack.browser, 1600, 900),
    });
  await page
    .getByRole("img", { name: /eskizas/ })
    .first()
    .waitFor();
};

const describeImage = async (page: Page): Promise<void> => {
  const label = "Generuoti · Vaizdo aprašymas";
  // A page load could stop the image while it is still being stored.
  await closeIdea(page);
  await page.getByRole("link", { name: "Nustatymai" }).click();
  await openInternalPart(page, "Vidinis kontekstas");
  await chooseTier(page, label, "Pagrindinis");
  await button(page, label).click();
  await page
    .getByText(/Vaizdo aprašymas baigtas/)
    .first()
    .waitFor();
};

const discuss = async (page: Page): Promise<void> => {
  await page.goto(stack.url);
  await openIdea(page, TITLE);
  await openTab(page, "Aptarimas");
  await button(page, ASK).click();
  const elapsed = page.getByText(/praėjo/).first();
  await elapsed.waitFor();
  check("7 a running job shows its elapsed time", true, await elapsed.innerText());
  await page.getByText(ANSWER).waitFor();
  const { imageCount } = stack.ai.requests.find((r) => r.task === "image_description")!;
  check(
    "3 discussion answers and receives the image",
    imageCount === 1 && stack.ai.requests.at(-1)?.user.includes("Blue calendar") === true,
    `${imageCount} image`,
  );
  await capture(page, "idea-1-idea");
};

/** The answer is slow here, so the board is open while the job still runs. */
const watchBoardIndicator = async (page: Page): Promise<void> => {
  const originalDelayMs = stack.ai.delayMs;
  await sendMessage(page, "Kas dar trukdo?");
  stack.ai.delayMs = SLOW_ANSWER_MS;
  await button(page, "Gauti atsakymą").click();
  await page
    .getByText(/praėjo/)
    .first()
    .waitFor();
  await page.keyboard.press("Escape");
  const indicator = page.getByRole("button", { name: "DI darbai" });
  await indicator.waitFor();
  await capture(page, "board-ai-working");
  await indicator.waitFor({ state: "detached", timeout: 2 * SLOW_ANSWER_MS });
  check("the board shows AI work only while it runs", true);
  stack.ai.delayMs = originalDelayMs;
  await openIdea(page, TITLE);
};

const forceFailure = async (page: Page): Promise<void> => {
  stack.ai.failNext(`Quota exceeded for key ${SECRET_KEY}`);
  await sendMessage(page, "Ar tikrai?");
  await button(page, "Gauti atsakymą").click();
  const alert = page.getByRole("alert").filter({ hasText: "nepavyko" });
  await alert.waitFor();
  const text = await alert.innerText();
  check("2 the error first tells what to do", text.includes("likučio arba plano"), text);
  await alert.getByText("Klaidos tekstas").click();
  const shown = await alert.locator("pre").innerText();
  check("7 the original error is one press away", shown.includes("Quota exceeded"), shown);
  check("4 the shown error hides the key", !shown.includes(SECRET_KEY));
  await capture(page, "job-failed");
  const before = stack.ai.requests.length;
  await page.reload();
  await alert.waitFor();
  await page.waitForTimeout(1500);
  check("7 nothing starts again after a reload", stack.ai.requests.length === before);
  await alert.getByRole("button", { name: /Bandyti dar kartą/ }).click();
  await alert.waitFor({ state: "detached" });
  await openTab(page, "Aptarimas");
  await page.getByText(ANSWER).nth(2).waitFor();
  check("7 retry works", true);
};

const consistencyRequests = () =>
  stack.ai.requests.filter(({ task }) => task === "consistency_check");

const answerQuestions = async (page: Page): Promise<void> => {
  await openTab(page, "Žingsnis");
  check(
    "no question is asked for money without a press",
    !stack.ai.requests.some((r) => /question/.test(r.task)),
  );
  await button(page, "Gauti pirmą klausimą").click();
  await waitForQuestion(page, QUESTION_TITLES[0]!);
  await openTab(page, "Aptarimas");
  await page.getByRole("textbox", { name: "Klauskite arba papasakokite daugiau" }).click();
  await page.keyboard.type("Tik nariai.");
  await button(page, "Siųsti").click();
  await button(page, "Gauti atsakymą").click();
  await page.getByText("Supratau.").waitFor();
  await capture(page, "idea-2-questions");
  await openTab(page, "Žingsnis");
  const stopWatching = await watchDialog(page);
  await option(page, "Tik nariai").click();
  await primary(page).click();
  await step(page, "description").waitFor();
  await chooseAction(page, "Ieškoti dar vieno klausimo");
  await openTab(page, "Žingsnis");
  await waitForQuestion(page, QUESTION_TITLES[1]!);
  const framesGone = await stopWatching();
  check("a new question does not reload the window", framesGone === 0, `${framesGone} frames`);
  await primary(page).click();
  await statusButton(page, "Paruošta").waitFor();
  check("the last answer moves the idea to Paruošta", true);
  check("without a known price no check starts by itself", consistencyRequests().length === 0);
};

const settleConflict = async (page: Page): Promise<void> => {
  stack.ai.conflict = CONFLICT;
  stack.ai.plantConflict = true;
  await chooseAction(page, "Tikrinti prieštaravimus");
  await openTab(page, "Žingsnis");
  await step(page, "conflict:").waitFor();
  stack.ai.plantConflict = false;
  const checks = consistencyRequests();
  const isClean = checks.every(
    ({ user }) =>
      !user.includes("Supratau") &&
      !user.includes("Tik nariai.\n") &&
      !user.includes("Idėja verta") &&
      !user.includes("Klientai rezervuoja laiką internetu"),
  );
  check(
    "5 the consistency request has no transcript and no description",
    checks.length > 0 && isClean,
    `${checks.length} request, ${checks.at(-1)?.user.length} chars`,
  );
  const cards = await page.locator("[data-choice-cards]").innerText();
  check(
    "5 a contradiction shows both statements",
    DECISIONS.every((decision) => cards.includes(decision)),
  );
  await capture(page, "conflict");
  await primary(page).click();
  await step(page, "description").waitFor();
};

const exportText = async (page: Page): Promise<void> => {
  await button(page, "Paruošti aprašymą").click();
  await button(page, "Patvirtinti").waitFor();
  await capture(page, "idea-3-ready");
  await button(page, "Patvirtinti").click();
  await step(page, "analysis").waitFor();
  const checksBefore = consistencyRequests().length;
  await chooseAction(page, "Eksportuoti");
  await step(page, "export").waitFor();
  await page.getByRole("region", { name: "Prieš eksportą" }).waitFor();
  const download = page.waitForEvent("download");
  await button(page, "Atsisiųsti").click();
  const file = await download;
  await page.getByText(`Atsisiųsta: ${file.suggestedFilename()}`).waitFor();
  check("19 a download tells its file name", true, file.suggestedFilename());
  check("an export starts no check", consistencyRequests().length === checksBefore);
  const markdown = await Bun.file(await file.path()).text();
  check("18 the file has no warnings unless asked", !markdown.includes("Įspėjimai"));
  await Bun.write(path.join(outDir, "export.md"), markdown);
  check(
    "3 the export has the precise description",
    markdown.includes("Rezervuoja tik registruoti nariai"),
  );
  check(
    "3 the export has no question list",
    QUESTION_TITLES.every((title) => !markdown.split("\n").includes(title)),
  );
  check("4 the export has no key", !markdown.includes(SECRET_KEY));
  await capture(page, "export");
};

const editGlossary = async (page: Page): Promise<void> => {
  await openInternals(page, stack.url, "Žodynas");
  await button(page, "Redaguoti „Narys“").click();
  await page.getByLabel("Reikšmė").fill("Registruotas klientas");
  await page.getByRole("button", { name: "Įrašyti", exact: true }).click();
  await page.getByText("Registruotas klientas").waitFor();
  await page.goto(stack.url);
  await openIdea(page, TITLE);
  await openPart(page, /^Žodynas/);
  await page.getByText("Registruotas klientas").waitFor();
  check("an edited glossary term shows in the idea", true);
};

const analyzeAndBuild = async (page: Page): Promise<void> => {
  await chooseAction(page, "Analizė ir technologijos");
  await button(page, "Patikrinti įgyvendinamumą").click();
  await page.getByText("Įgyvendinti galima.").waitFor();
  await capture(page, "idea-4-checked");
  await button(page, "Peržiūrėjau").click();
  await step(page, "build").waitFor();
  await page.getByLabel("Produkto adresas").fill("example.com");
  await button(page, "Įrašyti nuorodą").click();
  await page.getByRole("link", { name: "Atverti" }).waitFor();
  check("14 a saved link can be opened", true);
  await page.getByRole("dialog").getByText("Įgyvendinama", { exact: true }).waitFor();
  check("a saved link puts the mark on the idea", true);
  await capture(page, "idea-5-implementing");
};

const verify = async (page: Page): Promise<void> => {
  await button(page, "Įrašyti patikros rezultatą").click();
  const dialog = page.getByRole("dialog").last();
  await dialog.getByRole("textbox").fill(
    JSON.stringify([
      {
        title: "Mygtukas neveikia",
        detail: "Paspaudus nieko nevyksta",
        fixPrompt: "Pataisyk mygtuką",
      },
      { title: "Lėtas sąrašas", detail: "Kraunasi 9 s", fixPrompt: "Pagreitink sąrašą" },
    ]),
  );
  await dialog.getByRole("button", { name: "Įrašyti punktus (2)" }).click();
  await page.locator("[data-item-status]").nth(1).waitFor();
  check("the JSON of a testing agent still works", true);
  const chooser = page.waitForEvent("filechooser");
  await button(page, "Pridėti ekrano nuotrauką").click();
  await (
    await chooser
  ).setFiles({
    name: "klaida.png",
    mimeType: "image/png",
    buffer: await createImage(stack.browser, 800, 600),
  });
  await page
    .getByRole("img", { name: /klaida/ })
    .first()
    .waitFor();
  await button(page, "Kopijuoti pataisymus (2)").click();
  const copied = await page.evaluate(() => navigator.clipboard.readText());
  check(
    "3 all fix prompts copy as one prompt",
    copied.includes("Pataisyk mygtuką") && copied.includes("Pagreitink sąrašą"),
  );
  await page.locator("[data-item-status]").first().getByRole("radio", { name: "Padaryta" }).click();
  await capture(page, "idea-6-done");
};

const readSettings = async (page: Page): Promise<void> => {
  await page.goto(stack.url);
  await capture(page, "board");
  for (const tab of ["ai", "stats"]) {
    await page.goto(`${stack.url}/settings/${tab}`);
    await page.waitForTimeout(800);
    await capture(page, `settings-${tab}`);
  }
  await page.goto(`${stack.url}/settings/stats`);
  await page.getByText("Iš to duomenų bazė").waitFor();
  await Bun.write(
    path.join(outDir, "stats.txt"),
    await page.locator("main, body").last().innerText(),
  );
  await page.goto(`${stack.url}/settings/data`);
  await capture(page, "settings-data");
  const download = page.waitForEvent("download");
  await button(page, "Atsisiųsti kopiją").click();
  const backup = await Bun.file(await (await download).path()).text();
  await Bun.write(path.join(outDir, "backup.json"), backup);
  check(
    "4 a backup has the idea but no key",
    backup.includes(TITLE) && !backup.includes(SECRET_KEY),
    `${backup.length} chars`,
  );
  await button(page, "Rodyti frazę").click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Rodyti" }).click();
  await page.getByTestId("mnemonic").waitFor();
};

/** A backup must be enough to continue in a browser that never synced. */
const restoreBackup = async (): Promise<void> => {
  const { page } = await newDevice(stack.browser, "restored");
  await page.goto(`${stack.url}/settings/data`);
  await page.locator('input[accept*="json"]').setInputFiles(path.join(outDir, "backup.json"));
  await page.getByRole("dialog").getByRole("button", { name: "Atkurti" }).click();
  await page.getByText(/Atkurta įrašų/).waitFor();
  await page.goto(`${stack.url}/settings/stats`);
  await page.getByText("eskizas.png").waitFor();
  await page.goto(stack.url);
  await openIdea(page, TITLE);
  const image = page.getByRole("img", { name: /klaida/ }).first();
  await image.waitFor();
  const width = await image.evaluate((element: HTMLImageElement) => element.naturalWidth);
  check("a backup restores the idea with its images", width > 0, `image ${width}px wide`);
};

await runWithStack({ name: "flow", portOffset: 0, hasRelay: false }, async (started) => {
  stack = started;
  const { page } = await newDevice(stack.browser, "first");
  await page.goto(stack.url);
  await button(page, "Nauja idėja").waitFor();
  await capture(page, "first-run");
  await configureAi(page);
  await createIdea(page);
  await describeImage(page);
  await discuss(page);
  await watchBoardIndicator(page);
  await forceFailure(page);
  await answerQuestions(page);
  await settleConflict(page);
  await exportText(page);
  await editGlossary(page);
  await analyzeAndBuild(page);
  await verify(page);
  await readSettings(page);
  await restoreBackup();
  check("4 the server log has no key", !(await stack.readServerLog()).includes(SECRET_KEY));
});
