/** Drives one idea from the first note to the verified product. */
import path from "node:path";
import type { Page } from "playwright";
import { createImage } from "./create-image";
import { PLANTED_CONFLICT, QUESTION_TITLES } from "./fake-ai";
import { check, createCamera, newDevice, outDir } from "./harness";
import {
  button,
  chooseAction,
  chooseActionOnTier,
  configureProvider,
  openAdvancedSettings,
  openFold,
  setStatus,
  statusButton,
  typeInEditor,
  watchDialog,
} from "./page-actions";
import { runWithStack, type Stack } from "./stack";

const SECRET_KEY = "sk-e2e-SECRET-1234567890abcdef";
const TITLE = "Laiko rezervacija";
const SLOW_ANSWER_MS = 8000;
const CHECK = "Tikrinti prieštaravimus";
const PREPARE = "Paruošti tikslų aprašymą";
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
  await button(page, "Nauja idėja").click();
  await page.getByLabel("Pavadinimas").fill(TITLE);
  check("the one button of the empty board opens the new idea dialog", true);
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

/** A folded part loads its own data when it opens for the first time. */
const openLog = async (page: Page): Promise<void> => {
  const stopWatching = await watchDialog(page);
  await openFold(page, "DI darbų žurnalas");
  const framesGone = await stopWatching();
  check("opening a fold does not reload the window", framesGone === 0, `${framesGone} frames`);
};

const discuss = async (page: Page): Promise<void> => {
  await chooseActionOnTier(page, "Aprašyti vaizdą", "Pigus");
  await page.locator("[data-fold=logs]").getByText("Baigta", { exact: true }).first().waitFor();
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
  await setStatus(page, "Klausimai");
  const next = page.getByRole("button", { name: "Kitas klausimas", exact: true });
  await next.waitFor();
  check(
    "Moving to questions makes no request",
    !stack.ai.requests.some((r) => /question/.test(r.task)),
  );
  await next.click();
  await page.getByText(QUESTION_TITLES[0]!).first().waitFor();
  await page.getByRole("button", { name: "Atsakyti", exact: true }).click();
  check(
    "the main button puts the cursor into the answer",
    await page.evaluate(() => document.activeElement?.getAttribute("role") === "textbox"),
  );
  await typeInEditor(page, "Atsakykite arba klauskite", "Tik nariai.");
  await button(page, "Siųsti").click();
  await button(page, "Generuoti atsakymą").click();
  await page.getByText("Supratau.").waitFor();
  await capture(page, "idea-2-questions");
  stack.ai.plantConflict = true;
  const stopWatching = await watchDialog(page);
  await button(page, "Priimti").click();
  await next.click();
  await page.getByText(QUESTION_TITLES[1]!).first().waitFor();
  await page.waitForTimeout(1500);
  const framesGone = await stopWatching();
  check("a new question does not reload the window", framesGone === 0, `${framesGone} frames`);
  await button(page, "Priimti").click();
  await page.locator('[data-question-status="resolved"]').nth(1).waitFor();
  check("the consistency check does not start by itself", consistencyRequests().length === 0);
  await chooseAction(page, CHECK);
  const mark = page.getByRole("button", { name: "1 prieštaravimas" });
  await mark.click();
  await button(page, "Tai ne prieštaravimas").waitFor();
  const checks = consistencyRequests();
  const isClean =
    checks.length > 0 &&
    checks.every(
      ({ user }) =>
        !user.includes("Supratau") &&
        !user.includes("Tik nariai.\n") &&
        !user.includes("Idėja verta") &&
        !user.includes("Klientai rezervuoja laiką internetu"),
    );
  check(
    "5 the consistency request has no transcript and no description",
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
  await mark.waitFor({ state: "detached" });
  await page.keyboard.press("Escape");
  await next.click();
  await button(page, PREPARE).waitFor();
  check("the description is the next step when no question is left", true);
  await chooseAction(page, CHECK);
  await page
    .getByText(/Prieštaravimų patikra baigta/)
    .first()
    .waitFor();
};

const exportText = async (page: Page): Promise<void> => {
  await button(page, PREPARE).click();
  await statusButton(page, "Paruošta").waitFor();
  await page.getByText("Paruoštas tikslus aprašymas").waitFor();
  check("preparing the description moves the idea to Paruošta", true);
  await capture(page, "idea-3-ready");
  await button(page, "Patvirtinti").click();
  await page.getByText("Aprašymas patvirtintas ir atitinka").waitFor();
  const checksBefore = consistencyRequests().length;
  await button(page, "Eksportuoti").click();
  await page.getByText("Technologijos nepasirinktos").waitFor();
  check(
    "a new description does not make the check out of date",
    (await page.getByText(/keitėsi po paskutinės prieštaravimų patikros/).count()) === 0,
  );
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
  await openFold(page, "Vidinis kontekstas");
  await button(page, "Redaguoti „Narys“").click();
  await page.getByLabel("Reikšmė").fill("Registruotas klientas");
  await page.getByRole("button", { name: "Įrašyti", exact: true }).click();
  await page.getByText("Registruotas klientas").waitFor();
  check("a glossary term can be edited", true);
};

const analyzeAndBuild = async (page: Page): Promise<void> => {
  await chooseAction(page, "Patikrinti prieš eksportą");
  const report = page.getByText("Įgyvendinti galima.");
  await report.waitFor();
  await capture(page, "idea-4-checked");
  await button(page, "Peržiūrėjau").click();
  await report.waitFor({ state: "detached" });
  const sent = stack.ai.requests.length;
  await page.reload();
  await openFold(page, "Patikros rezultatai");
  await report.waitFor();
  check("a reviewed report folds and stays readable for free", stack.ai.requests.length === sent);
  await openFold(page, "Įgyvendinimas");
  await page.getByLabel("Nuoroda").fill("example.com");
  await page.getByRole("button", { name: "Įrašyti", exact: true }).click();
  await page.getByText("Išsaugota", { exact: true }).waitFor();
  await page.getByRole("link", { name: "Atverti" }).waitFor();
  check("14 a saved link is confirmed and can be opened", true);
  await page.getByRole("button", { name: "Įgyvendinama", exact: true }).waitFor();
  check("a saved link puts the mark on the idea", true);
  await capture(page, "idea-5-implementing");
  await setStatus(page, "Baigta");
  await button(page, "Patikrinti įgyvendinimą").click();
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
  for (const tab of ["ai", "stats"]) {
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
  await page.goto(`${stack.url}/settings/data`);
  await page.locator('input[accept*="json"]').setInputFiles(path.join(outDir, "backup.json"));
  await page.getByRole("dialog").getByRole("button", { name: "Atkurti" }).click();
  await page.getByText(/Atkurta įrašų/).waitFor();
  await page.goto(`${stack.url}/settings/stats`);
  await page.getByText("eskizas.png").waitFor();
  await page.goto(stack.url);
  await page.getByRole("link", { name: TITLE }).click();
  await openFold(page, "Patikra");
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
  await openLog(page);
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
