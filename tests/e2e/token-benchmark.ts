/**
 * Measures the tokens of one whole idea: create, discuss, ten questions with decisions,
 * consistency, precise description and export. BASELINE_DIST names another build of this interface
 * to compare with.
 * The input and the visible answer are counted. The thoughts are simulated, see fake-gemini.ts.
 */
import type { Page } from "playwright";
import { JOB_LIMITS } from "@/features/routing/job-limits";
import { installFakeGemini, type GeminiCall } from "./fake-gemini";
import { check, createCamera, newDevice, openBrowser, outDir, results } from "./harness";
import {
  button,
  chooseAction,
  createIdeaNamed,
  openAdvancedSettings,
  openBlock,
  openIdea,
  openModelList,
  setLevel,
} from "./page-actions";
import {
  CONTRADICTION,
  DESCRIPTION,
  MODEL,
  SIGNATURE,
  termOf,
  TITLE,
  TOPICS,
} from "./token-scenario";
import { waitUntilReady } from "./wait-until-ready";
import { openTab, option, primary, step, waitForQuestion } from "./wizard-actions";

const DEFAULT_FIRST_PORT = 3100;
/** The second question brings the term, so the request after it is the first that can name it. */
const FIRST_WITH_TERM = 2;
const FIRST_PORT = Number(process.env.E2E_FIRST_PORT ?? DEFAULT_FIRST_PORT) + 150;
const baseline = process.env.BASELINE_DIST;
const capture = await createCamera();
const browser = await openBrowser();

const startServer = (port: number, distDir: string | undefined) =>
  Bun.spawn(["bun", "src/server/index.ts"], {
    env: {
      ...process.env,
      NODE_ENV: "production",
      PORT: String(port),
      EVOLU_RELAY_URL: "",
      ...(distDir && { DIST_DIR: distDir }),
    },
    stdout: "ignore",
  });

const configureGemini = async (page: Page, url: string): Promise<void> => {
  await page.goto(`${url}/settings/ai`);
  await page.locator("#provider").click();
  await page.getByRole("option", { name: /Gemini/ }).click();
  await page.getByLabel("API raktas").fill("fake-gemini-key");
  await page.getByRole("button", { name: "Įrašyti" }).last().click();
  await openModelList(page);
  await button(page, MODEL).click();
};

/** Each press asks for one question, so that the count of requests is the same in every run. */
const answerQuestions = async (page: Page): Promise<void> => {
  for (const [index, { title }] of TOPICS.entries()) {
    if (index === 0) await button(page, "Gauti pirmą klausimą").click();
    else await chooseAction(page, "Ieškoti dar vieno klausimo");
    await openTab(page, "Žingsnis");
    await waitForQuestion(page, title);
    await primary(page).click();
    await step(page, "description").waitFor();
  }
};

const checkConsistency = async (page: Page): Promise<boolean> => {
  await chooseAction(page, "Tikrinti prieštaravimus");
  await openTab(page, "Žingsnis");
  await step(page, "conflict:").waitFor();
  const isCaught = await page.getByText(CONTRADICTION.statementB).first().isVisible();
  await option(page, "Tinka abu").click();
  await primary(page).click();
  await step(page, "description").waitFor();
  return isCaught;
};

const exportText = async (page: Page): Promise<string> => {
  await button(page, "Paruošti aprašymą").click();
  await button(page, "Patvirtinti").click();
  await step(page, "analysis").waitFor();
  await chooseAction(page, "Eksportuoti");
  const download = page.waitForEvent("download");
  await button(page, "Atsisiųsti").click();
  return Bun.file(await (await download).path()).text();
};

/** Everything that the browser keeps: the backup, the caches and the private databases. */
const readStoredText = async (page: Page, url: string): Promise<string> => {
  await page.goto(`${url}/settings/data`);
  const download = page.waitForEvent("download");
  await button(page, "Atsisiųsti kopiją").click();
  const backup = await Bun.file(await (await download).path()).text();
  const browserText = await page.evaluate(async () => {
    const names = await caches.keys();
    const cached = await Promise.all(
      names
        .filter((name) => name.startsWith("ai-"))
        .map(async (name) => {
          const cache = await caches.open(name);
          const responses = await Promise.all((await cache.keys()).map((key) => cache.match(key)));
          return Promise.all(responses.map((response) => response?.text() ?? ""));
        }),
    );
    // The page runs this text alone, so its helpers must stand inside.
    // oxlint-disable-next-line unicorn/consistent-function-scoping
    const open = (name: string): Promise<IDBDatabase> =>
      new Promise((resolve, reject) => {
        const request = indexedDB.open(name);
        request.addEventListener("success", () => resolve(request.result));
        request.addEventListener("error", () => reject(request.error));
      });
    // oxlint-disable-next-line unicorn/consistent-function-scoping
    const readAll = (store: IDBObjectStore): Promise<unknown[]> =>
      new Promise((resolve, reject) => {
        const request = store.getAll();
        request.addEventListener("success", () => resolve(request.result));
        request.addEventListener("error", () => reject(request.error));
      });
    const databases = await Promise.all(
      (await indexedDB.databases()).map(async ({ name }) => {
        const database = await open(name!);
        const stores = [...database.objectStoreNames];
        const rows = stores.length
          ? await Promise.all(
              stores.map((store) => readAll(database.transaction(store).objectStore(store))),
            )
          : [];
        database.close();
        return rows;
      }),
    );
    return JSON.stringify([cached, databases]);
  });
  return backup + browserText;
};

const readCosts = async (page: Page, url: string): Promise<string> => {
  await page.goto(`${url}/settings/ai`);
  await openAdvancedSettings(page);
  const row = page.getByRole("row", { name: /klausim/i }).last();
  await row.scrollIntoViewIfNeeded();
  await capture(page, "token-stats");
  const questionRow = await row.innerText();
  await openBlock(page, "DI užklausų žurnalas");
  await page.locator("#debug-entries li > button").first().click();
  await page
    .getByText(/Mąstymo riba/)
    .first()
    .scrollIntoViewIfNeeded();
  await capture(page, "token-debug-entry");
  return questionRow;
};

const runScenario = async (port: number, distDir?: string) => {
  const url = `http://localhost:${port}`;
  const server = startServer(port, distDir);
  const { context, page } = await newDevice(browser, distDir ? "before" : "after", {
    serviceWorkers: "block",
  });
  await context.addInitScript(() => Object.defineProperty(navigator, "gpu", { value: undefined }));
  let isContradictionOpen = true;
  const calls = await installFakeGemini(context, () => isContradictionOpen);
  try {
    await waitUntilReady(url);
    await configureGemini(page, url);
    // Only presses may start requests, or the runs could not be compared.
    await setLevel(page, url, "Išjungta");
    await page.goto(url);
    await createIdeaNamed(page, TITLE, DESCRIPTION);
    await openIdea(page, TITLE);
    await openTab(page, "Aptarimas");
    await button(page, "Gauti Amber nuomonę").click();
    await page.getByText("Idėja verta dėmesio. Patikslinkite").waitFor();
    await openTab(page, "Žingsnis");
    await answerQuestions(page);
    const isCaught = await checkConsistency(page);
    isContradictionOpen = false;
    const exported = await exportText(page);
    const stored = await readStoredText(page, url);
    const questionStats = await readCosts(page, url);
    return { calls, isCaught, exported, stored, questionStats };
  } catch (error) {
    await page.screenshot({ path: `${outDir}/benchmark-${port}.png` });
    throw error;
  } finally {
    await context.close();
    server.kill();
    await server.exited;
  }
};
type Run = Awaited<ReturnType<typeof runScenario>>;

const sum = (calls: ReadonlyArray<GeminiCall>, key: "input" | "thoughts" | "answer"): number =>
  calls.reduce((total, call) => total + call[key], 0);
const totalOf = (calls: ReadonlyArray<GeminiCall>): number =>
  sum(calls, "input") + sum(calls, "thoughts") + sum(calls, "answer");

const percent = (ratio: number): string => `${(ratio * 100).toFixed(1)} %`;

const report = (name: string, { calls }: Run): void => {
  console.log(`\n${name}`);
  const groups = [...Map.groupBy(calls, ({ kind }) => kind), ["TOTAL", calls] as const];
  console.table(
    groups.map(([kind, group]) => ({
      kind,
      calls: group.length,
      input: sum(group, "input"),
      thoughts: sum(group, "thoughts"),
      answer: sum(group, "answer"),
      total: totalOf(group),
    })),
  );
};

const checkRun = ({ calls, isCaught, exported, stored, questionStats }: Run): void => {
  const questions = calls.filter(({ kind }) => kind === "question-generation");
  check(
    "each question request names every covered topic",
    questions.every(({ text }, index) =>
      TOPICS.slice(0, index).every(({ title }) => text.includes(title)),
    ),
  );
  check(
    "question requests hold term names without definitions",
    questions.slice(FIRST_WITH_TERM).every(({ text }) => text.includes(termOf(1).term)) &&
      questions.every(({ text }) => !text.includes(termOf(1).definition)),
  );
  check(
    "each request holds its schema once and both caps",
    calls.every(
      ({ text, generationConfig: { maxOutputTokens, thinkingConfig } }) =>
        text.split("How sure you are").length === 2 && Boolean(maxOutputTokens && thinkingConfig),
    ),
  );
  check(
    "thoughts for a question stay in the budget",
    questions.every(({ thoughts }) => thoughts <= JOB_LIMITS["question-generation"].thinking),
  );
  check("the planted contradiction reaches the check and the page", isCaught);
  const precise = calls.find(({ kind }) => kind === "precise-description");
  check(
    "the precise description gets each whole decision and definition",
    TOPICS.every(({ decision }) => precise?.text.includes(decision)) &&
      Boolean(precise?.text.includes(termOf(1).definition)),
  );
  check(
    "the export has each rule and edge case, and no question",
    TOPICS.every(
      ({ title, rule, edge }) =>
        exported.includes(rule) && exported.includes(edge) && !exported.includes(title),
    ),
  );
  check(
    "no signature in stored data or in a request",
    ![stored, ...calls.map(({ raw }) => raw)].some((text) => text.includes(SIGNATURE)) &&
      stored.includes(TITLE),
  );
  check("the stored usage is marked as derived", stored.includes("inputDerived"));
  check("Stats shows the thoughts of a job kind", /%/.test(questionStats), questionStats);
};

const runs = await Promise.allSettled([
  runScenario(FIRST_PORT),
  ...(baseline ? [runScenario(FIRST_PORT + 1, baseline)] : []),
]);
await browser.close();
for (const run of runs) if (run.status === "rejected") throw run.reason;
const [after, before] = runs.flatMap((run) => (run.status === "fulfilled" ? [run.value] : []));
if (before) report("Before", before);
report("After", after!);
checkRun(after!);
if (before) {
  const saved = 1 - totalOf(after!.calls) / totalOf(before.calls);
  const savedInput = 1 - sum(after!.calls, "input") / sum(before.calls, "input");
  console.log(
    `Saved: ${percent(saved)}. Input alone, which is not simulated: ${percent(savedInput)}`,
  );
}
process.exit(results.every(({ isPassed }) => isPassed) ? 0 : 1);
