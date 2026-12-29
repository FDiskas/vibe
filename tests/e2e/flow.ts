/** Drives one idea from the first note to the verified product. */
import path from "node:path";
import type { Page } from "playwright";
import { createImage } from "./create-image";
import { PLANTED_CONFLICT, QUESTION_TITLES } from "./fake-ai";
import { check, createCamera, newDevice, outDir } from "./harness";
import {
  button,
  chooseTier,
  configureProvider,
  section,
  typeInEditor,
  watchDialog,
} from "./page-actions";
import { runWithStack, type Stack } from "./stack";

const SECRET_KEY = "sk-e2e-SECRET-1234567890abcdef";
const TITLE = "Laiko rezervacija";
const SLOW_ANSWER_MS = 8000;
const capture = await createCamera();
let stack: Stack;

const configureAi = async (page: Page): Promise<void> => {
  const { url, ai } = stack;
  await configureProvider(page, { url, aiUrl: ai.url, model: "fake-model", key: SECRET_KEY });
  await page.locator("summary", { hasText: "Modelio galimybės" }).click();
  await page.getByRole("switch", { name: "Vaizdų supratimas" }).click();
  await button(page, "Tikrinti ryšį").click();
  await page.getByText("Ryšys veikia").waitFor();
  check("4 connection test works with an API key", true);
};

const createIdea = async (page: Page): Promise<void> => {
  await page.goto(stack.url);
  await button(page, "Nauja idėja").click();
  await page.getByLabel("Pavadinimas").fill(TITLE);
  await typeInEditor(
    page,
    "Aprašymas",
    "Klientai rezervuoja laiką internetu. Rezervuoti galima be paskyros.",
  );
  await capture(page, "new-idea");
  await page.getByRole("button", { name: "Sukurti" }).click();
  await page.getByRole("link", { name: TITLE }).click();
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

/** A section loads its own data when it opens for the first time. */
const openAnalysis = async (page: Page): Promise<void> => {
  const stopWatching = await watchDialog(page);
  await section(page, "Analizė");
  await button(page, "Pradėti").waitFor();
  const framesGone = await stopWatching();
  check("opening a section does not reload the window", framesGone === 0, `${framesGone} frames`);
};

const discuss = async (page: Page): Promise<void> => {
  await section(page, "Vidinis DI kontekstas");
  await chooseTier(page, "Generuoti · Vaizdo aprašymas", "Pigus");
  await button(page, /Generuoti · Vaizdo/).click();
  await section(page, "Fono darbų logai");
  await page.getByRole("dialog").getByText("Baigta", { exact: true }).first().waitFor();
  await section(page, "Aprašymas ir aptarimas");
  await button(page, "Aptarti idėją").click();
  await page
    .getByText(/praėjo/)
    .first()
    .waitFor();
  check(
    "7 a running job shows its elapsed time",
    true,
    await page
      .getByText(/praėjo/)
      .first()
      .innerText(),
  );
  await page.getByRole("dialog").getByText("Idėja verta dėmesio").waitFor();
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
  stack.ai.delayMs = SLOW_ANSWER_MS;
  await button(page, "Aptarti idėją").click();
  await page
    .getByText(/praėjo/)
    .first()
    .waitFor();
  await page.keyboard.press("Escape");
  const card = page.getByRole("listitem").filter({ has: page.getByRole("link", { name: TITLE }) });
  const indicator = card.getByText("Amber analizuoja idėją");
  await indicator.waitFor();
  await capture(page, "board-ai-working");
  await indicator.waitFor({ state: "detached", timeout: 2 * SLOW_ANSWER_MS });
  check("the board shows AI work on a card only while it runs", true);
  stack.ai.delayMs = originalDelayMs;
  await page.getByRole("link", { name: TITLE }).click();
};

const openFromPlaceholder = async (page: Page): Promise<void> => {
  await page.goto(stack.url);
  await page.getByRole("listitem").getByRole("button", { name: "Nauja idėja" }).click();
  await page.getByLabel("Pavadinimas").waitFor();
  check("the empty card opens the new idea dialog", true);
  await page.keyboard.press("Escape");
};

const forceFailure = async (page: Page): Promise<void> => {
  stack.ai.failNext(`Quota exceeded for key ${SECRET_KEY}`);
  await button(page, "Aptarti idėją").click();
  await page
    .getByRole("alert")
    .getByText(/nepavyko/)
    .waitFor();
  const shown = await page.locator("pre").first().innerText();
  check("7 a failed job shows the real error", shown.includes("Quota exceeded"), shown);
  check("4 the shown error hides the key", !shown.includes(SECRET_KEY));
  const alert = await page.getByRole("alert").first().innerText();
  check("2 the error comes with advice", alert.includes("likučio arba plano"), alert);
  check(
    "3 a failed discussion shows no second way to start it",
    (await page.getByRole("button", { name: "Aptarti idėją" }).count()) === 0,
  );
  await capture(page, "job-failed");
  const before = stack.ai.requests.length;
  await page.reload();
  await page
    .getByRole("alert")
    .getByText(/nepavyko/)
    .waitFor();
  await page.waitForTimeout(1500);
  check("7 nothing starts again after a reload", stack.ai.requests.length === before);
  await button(page, "Bandyti dar kartą").click();
  await page
    .getByRole("alert")
    .getByText(/nepavyko/)
    .waitFor({ state: "detached" });
  await page.getByText("Idėja verta dėmesio").nth(1).waitFor();
  check("7 retry works", true);
};

const consistencyRequests = () =>
  stack.ai.requests.filter(({ task }) => task === "consistency_check");

const answerQuestions = async (page: Page): Promise<void> => {
  await button(page, /Į „Klausimai/).click();
  await button(page, "Generuoti klausimus").waitFor();
  check(
    "Moving to questions makes no request",
    !stack.ai.requests.some((r) => /question/.test(r.task)),
  );
  const update = page.getByRole("button", { name: "Atnaujinti klausimus" });
  check("an idea without questions offers only to generate them", (await update.count()) === 0);
  await button(page, "Generuoti klausimus").click();
  await page.getByText(QUESTION_TITLES[0]!).first().waitFor();
  await update.first().waitFor();
  check(
    "an idea with questions offers only to update them",
    (await page.getByRole("button", { name: "Generuoti klausimus" }).count()) === 0,
  );
  await typeInEditor(page, "Atsakykite arba klauskite", "Tik nariai.");
  await button(page, "Siųsti").click();
  await button(page, "Generuoti atsakymą").click();
  await page.getByText("Supratau.").waitFor();
  await capture(page, "idea-2-questions");
  stack.ai.plantConflict = true;
  const stopWatching = await watchDialog(page);
  await button(page, "Priimti").click();
  await button(page, "Atnaujinti klausimus").click();
  await page.getByText(QUESTION_TITLES[1]!).first().waitFor();
  await page.waitForTimeout(1500);
  const framesGone = await stopWatching();
  check("a new question does not reload the window", framesGone === 0, `${framesGone} frames`);
  check("the consistency check does not start by itself", consistencyRequests().length === 0);
  await section(page, "Prieštaravimai");
  await page.getByText("Prieštaravimai dar netikrinti").waitFor();
  await button(page, "Tikrinti prieštaravimus").click();
  await button(page, "Tai ne prieštaravimas").waitFor();
  const checks = consistencyRequests();
  const isClean =
    checks.length > 0 &&
    checks.every(
      ({ user }) =>
        !user.includes("Supratau") &&
        !user.includes("Tik nariai.\n") &&
        !user.includes("Idėja verta"),
    );
  check(
    "5 the consistency request has no transcript",
    isClean,
    `${checks.length} request, ${checks.at(-1)?.user.length} chars`,
  );
  check(
    "5 a planted contradiction shows both statements",
    await page.getByText(PLANTED_CONFLICT.statementB).first().isVisible(),
  );
  await capture(page, "conflict");
  stack.ai.plantConflict = false;
  await button(page, "Tai ne prieštaravimas").click();
  await section(page, "Klausimai");
  await button(page, "Priimti").click();
  await page.locator('[data-question-status="resolved"]').nth(1).waitFor();
  await section(page, "Prieštaravimai");
  await button(page, "Tikrinti prieštaravimus").click();
  await page.getByText("Atvirų prieštaravimų nėra").waitFor();
  await page.getByRole("combobox", { name: "Būsena" }).click();
  await page.getByRole("option", { name: "Paruošta" }).click();
  await page.getByRole("combobox", { name: "Būsena" }).filter({ hasText: "Paruošta" }).waitFor();
  check("3 the idea moves to Paruošta after manual review", true);
};

const exportText = async (page: Page): Promise<void> => {
  await section(page, "Tikslus aprašymas");
  const prepared = page.getByText("Paruoštas tikslus aprašymas");
  await button(page, /^Paruošti/).click();
  await prepared.waitFor();
  await capture(page, "idea-3-ready");
  await button(page, "Patvirtinti").click();
  await page.getByText("Aprašymas patvirtintas ir atitinka").waitFor();
  const checksBefore = consistencyRequests().length;
  await button(page, "Eksportuoti").click();
  await page.getByText("Idėja keitėsi po paskutinės prieštaravimų patikros").waitFor();
  const download = page.waitForEvent("download");
  await page
    .getByRole("dialog")
    .last()
    .getByRole("button", { name: /Atsisiųsti/ })
    .click();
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
    QUESTION_TITLES.every((title) => !markdown.includes(title)),
  );
  check("4 the export has no key", !markdown.includes(SECRET_KEY));
  await capture(page, "export");
  await page.keyboard.press("Escape");
};

const editGlossary = async (page: Page): Promise<void> => {
  await section(page, "Žodynas");
  await button(page, "Redaguoti „Narys“").click();
  await page.getByLabel("Reikšmė").fill("Registruotas klientas");
  await page.getByRole("button", { name: "Įrašyti", exact: true }).click();
  await page.getByText("Registruotas klientas").waitFor();
  check("a glossary term can be edited", true);
};

const analyzeAndBuild = async (page: Page): Promise<void> => {
  await page.getByRole("combobox", { name: "Būsena" }).click();
  await page.getByRole("option", { name: "Analizuojama" }).click();
  await button(page, "Pradėti").click();
  await page.getByText("Įgyvendinti galima.").waitFor();
  await capture(page, "idea-4-analyzing");
  await button(page, /Į „Įgyvendinama/).click();
  await page.getByLabel("Nuoroda").fill("example.com");
  await page.getByRole("button", { name: "Įrašyti", exact: true }).click();
  await page.getByText("Išsaugota", { exact: true }).waitFor();
  await page.getByRole("link", { name: "Atverti" }).waitFor();
  check("14 a saved link is confirmed and can be opened", true);
  await capture(page, "idea-5-implementing");
  await button(page, /Į „Baigta/).click();
};

const verify = async (page: Page): Promise<void> => {
  await button(page, "Importuoti").click();
  await page.getByLabel("Radiniai JSON formatu").fill(
    JSON.stringify([
      {
        title: "Mygtukas neveikia",
        detail: "Paspaudus nieko nevyksta",
        fixPrompt: "Pataisyk mygtuką",
      },
      {
        title: "Lėtas sąrašas",
        detail: "Kraunasi 9 s",
        fixPrompt: "Pagreitink sąrašą",
      },
    ]),
  );
  await page.getByRole("dialog").last().getByRole("button", { name: "Importuoti" }).click();
  await page.locator("[data-item-status]").nth(1).waitFor();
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
  await button(page, /Kopijuoti visus pataisymus/).click();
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
  for (const tab of ["ai", "stats", "appearance"]) {
    await page.goto(`${stack.url}/settings/${tab}`);
    await page.waitForTimeout(800);
    await capture(page, `settings-${tab}`);
  }
  await page.goto(`${stack.url}/settings/stats`);
  await page.getByText("DI darbai").waitFor();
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
  await page.goto(stack.url);
  await button(page, "Jau turiu paskyrą").click();
  await page.locator('input[accept*="json"]').setInputFiles(path.join(outDir, "backup.json"));
  await page.getByRole("dialog").getByRole("button", { name: "Atkurti" }).click();
  await page.getByText(/Atkurta įrašų/).waitFor();
  await page.goto(`${stack.url}/settings/stats`);
  await page.getByText("eskizas.png").waitFor();
  await page.goto(stack.url);
  await page.getByRole("link", { name: TITLE }).click();
  const image = page.getByRole("img", { name: /klaida/ }).first();
  await image.waitFor();
  const width = await image.evaluate((element: HTMLImageElement) => element.naturalWidth);
  check("a backup restores the idea with its images", width > 0, `image ${width}px wide`);
};

await runWithStack({ name: "flow", portOffset: 0 }, async (started) => {
  stack = started;
  const { page } = await newDevice(stack.browser, "first");
  await page.goto(stack.url);
  await button(page, "Pradėti be DI").waitFor();
  await capture(page, "onboarding");
  await button(page, "Pradėti be DI").click();
  await configureAi(page);
  await openFromPlaceholder(page);
  await createIdea(page);
  await openAnalysis(page);
  await discuss(page);
  await watchBoardIndicator(page);
  await forceFailure(page);
  await answerQuestions(page);
  await exportText(page);
  await editGlossary(page);
  await analyzeAndBuild(page);
  await verify(page);
  await readSettings(page);
  await restoreBackup();
  check("4 the server log has no key", !(await stack.readServerLog()).includes(SECRET_KEY));
});
