/**
 * Measures the tokens of one whole idea: create, discuss, ten questions with decisions,
 * consistency, precise description and export. BASELINE_DIST names an older build to compare with.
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
  openBlock,
  openModelList,
  setStatus,
  statusButton,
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

const DEFAULT_FIRST_PORT = 3100;
/** The second question brings the term, so the request after it is the first that can name it. */
const FIRST_WITH_TERM = 2;
const FIRST_PORT = Number(process.env.E2E_FIRST_PORT ?? DEFAULT_FIRST_PORT) + 150;
const MIN_SAVING = 0.4;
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

/** Only the older version greets with a dialog. */
const closeGreeting = async (page: Page, url: string): Promise<void> => {
  await page.goto(url);
  await button(page, "Pradėti be DI").click();
};

const configureGemini = async (page: Page, url: string): Promise<void> => {
  await page.goto(`${url}/settings/ai`);
  await page.locator("#provider").click();
  await page.getByRole("option", { name: /Gemini/ }).click();
  await page.getByLabel("API raktas").fill("fake-gemini-key");
  await page.getByRole("button", { name: "Įrašyti" }).last().click();
  await openModelList(page);
  await button(page, MODEL).click();
};

/** The older version asks the next question by itself. */
const answerQuestions = async (page: Page, isBaseline: boolean): Promise<void> => {
  if (isBaseline) await button(page, /Į „Klausimai/).click();
  else {
    await setStatus(page, "Klausimai");
    await button(page, "Kitas klausimas").click();
  }
  for (const { title, decision } of TOPICS) {
    const question = page.locator('[data-question-status="open"]').filter({ hasText: title });
    await question.waitFor();
    await question.getByRole("button", { name: "Sprendimas ranka" }).click();
    await question.getByRole("textbox", { name: "Sprendimas", exact: true }).click();
    await page.keyboard.press("Control+a");
    await page.keyboard.insertText(decision);
    await question.getByRole("button", { name: "Įrašyti sprendimą" }).click();
    await question.waitFor({ state: "detached" });
    if (!isBaseline) await button(page, "Kitas klausimas").click();
  }
};

/** The older version has all sections one below the other, and each opens from its heading. */
const openOldSection = async (page: Page, name: string): Promise<void> => {
  // It also moves the idea by itself, which closes the sections.
  await page.getByRole("combobox", { name: "Būsena" }).filter({ hasText: "Paruošta" }).waitFor();
  const trigger = page.locator("h3 button", { hasText: name }).first();
  if ((await trigger.getAttribute("aria-expanded")) === "false") await trigger.click();
};

const checkConsistency = async (page: Page, isBaseline: boolean): Promise<boolean> => {
  if (isBaseline) {
    await openOldSection(page, "Prieštaravimai");
    await button(page, "Tikrinti prieštaravimus").click();
  } else {
    await chooseAction(page, "Tikrinti prieštaravimus");
    await page.getByRole("button", { name: "1 prieštaravimas" }).click();
  }
  const dismiss = button(page, "Tai ne prieštaravimas");
  await dismiss.waitFor();
  const isCaught = await page.getByText(CONTRADICTION.statementB).first().isVisible();
  await dismiss.click();
  if (!isBaseline) {
    await page.keyboard.press("Escape");
    await page.getByRole("dialog", { name: "Prieštaravimai" }).waitFor({ state: "detached" });
  }
  return isCaught;
};

const exportText = async (page: Page, isBaseline: boolean): Promise<string> => {
  if (isBaseline) await openOldSection(page, "Tikslus aprašymas");
  else {
    await button(page, "Paruošti tikslų aprašymą").click();
    await statusButton(page, "Paruošta").waitFor();
  }
  await button(page, "Patvirtinti").click();
  await page.getByText("Aprašymas patvirtintas ir").waitFor();
  await button(page, "Eksportuoti").click();
  const download = page.waitForEvent("download");
  await page
    .getByRole("dialog")
    .last()
    .getByRole("button", { name: /Atsisiųsti/ })
    .click();
  const text = await Bun.file(await (await download).path()).text();
  await page.keyboard.press("Escape");
  return text;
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
  await page.goto(`${url}/settings/stats`);
  const row = page.getByRole("row", { name: /klausim/i }).last();
  await row.scrollIntoViewIfNeeded();
  await capture(page, "token-stats");
  const questionRow = await row.innerText();
  await page.goto(`${url}/settings/ai`);
  await openBlock(page, "AI debug log");
  await page.locator("#debug-entries li > button").first().click();
  await page
    .getByText(/Mąstymo riba/)
    .first()
    .scrollIntoViewIfNeeded();
  await capture(page, "token-debug-entry");
  return questionRow;
};

const runScenario = async (port: number, distDir: string | undefined, isBaseline: boolean) => {
  const url = `http://localhost:${port}`;
  const server = startServer(port, distDir);
  const { context, page } = await newDevice(browser, isBaseline ? "before" : "after", {
    serviceWorkers: "block",
  });
  await context.addInitScript(() => Object.defineProperty(navigator, "gpu", { value: undefined }));
  let isContradictionOpen = true;
  const calls = await installFakeGemini(context, () => isContradictionOpen);
  try {
    await waitUntilReady(url);
    if (isBaseline) await closeGreeting(page, url);
    await configureGemini(page, url);
    await page.goto(url);
    await createIdeaNamed(page, TITLE, DESCRIPTION);
    await page.getByRole("link", { name: TITLE }).click();
    await button(page, "Aptarti idėją").click();
    await page.getByText("Idėja verta dėmesio").waitFor();
    await answerQuestions(page, isBaseline);
    const isCaught = await checkConsistency(page, isBaseline);
    isContradictionOpen = false;
    const exported = await exportText(page, isBaseline);
    const stored = await readStoredText(page, url);
    const questionStats = isBaseline ? "" : await readCosts(page, url);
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
  runScenario(FIRST_PORT, undefined, false),
  ...(baseline ? [runScenario(FIRST_PORT + 1, baseline, true)] : []),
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
  check("total tokens are down at least 40 percent", saved >= MIN_SAVING, percent(saved));
  console.log(`Input alone, which is not simulated: ${percent(savedInput)}`);
}
process.exit(results.every(({ isPassed }) => isPassed) ? 0 : 1);
