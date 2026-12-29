/** Proves that the user picks the local model, and that a model that fails is not tried again. */
import type { Browser, Page } from "playwright";
import { curatedModelsFor } from "@/features/local/curated-models";
import { LOCAL_KEYS } from "@/lib/local-keys";
import { installFakeHub } from "./fake-hub";
import { installFakeLocal, type FakeDevice, type FakeLocal } from "./fake-local";
import { check, createCamera, newDevice, PHONE } from "./harness";
import {
  button,
  configureProvider,
  createIdeaNamed,
  openAdvancedSettings,
  openBlock,
  openFold,
  routeOf,
} from "./page-actions";
import { runWithStack, type Stack } from "./stack";

const TITLE = "Vietinių modelių idėja";
const LOAD_ERROR = "Out of memory: E2E-9";
const PHONE_AGENT =
  "Mozilla/5.0 (Linux; Android 16; Pixel 10) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/145.0.0.0 Mobile Safari/537.36";
const VERIFIED = curatedModelsFor({ hasF16: true });
const idOf = (name: string): string => VERIFIED.find((model) => model.name === name)!.id;
const QWEN_9B = idOf("Qwen3.5 9B");
const QWEN_4B = idOf("Qwen3.5 4B");
const JOBS = {
  glossary: "Terminų rinkimas",
  summary: "Vidinė santrauka",
  topics: "Temų žymėjimas",
};
const capture = await createCamera();

const picker = (page: Page) => page.getByRole("button", { name: /^Lokalus modelis:/ });
const options = (page: Page) => page.locator("[data-slot=popover-content] button[aria-pressed]");
const option = (page: Page, name: string) => options(page).filter({ hasText: name });
const group = (page: Page, name: string) => page.getByRole("region", { name });

const openSettings = async (page: Page, { url }: Stack): Promise<void> => {
  await page.goto(`${url}/settings/ai`);
  await openAdvancedSettings(page);
  await picker(page).waitFor();
};

const pick = async (page: Page, stack: Stack, name: string): Promise<void> => {
  await openSettings(page, stack);
  await picker(page).click();
  await option(page, name).click();
  await page.getByRole("button", { name: `Lokalus modelis: ${name}` }).waitFor();
};

const openContextSection = async (page: Page, { url }: Stack): Promise<void> => {
  await page.goto(url);
  await page.getByRole("link", { name: TITLE }).click();
  await openFold(page, "Vidinis kontekstas");
};

const jobButton = (page: Page, job: string) => button(page, `Generuoti · ${job}`);
const labelOf = (page: Page, job: string): Promise<string> => routeOf(jobButton(page, job));

const waitUntil = async (page: Page, isReached: () => boolean): Promise<void> => {
  for (let left = 100; left > 0 && !isReached(); left -= 1) await page.waitForTimeout(100);
};

interface DeviceOptions {
  readonly name: string;
  readonly downloaded: ReadonlyArray<string>;
  readonly device?: FakeDevice;
  readonly context?: Parameters<Browser["newContext"]>[0];
}

const openApp = async (stack: Stack, setup: DeviceOptions) => {
  const { name, downloaded, device = {} } = setup;
  const { context, page } = await newDevice(stack.browser, name, setup.context);
  const local = await installFakeLocal(context, { downloaded, device });
  await installFakeHub(context);
  await page.goto(stack.url);
  await configureProvider(page, { url: stack.url, aiUrl: stack.ai.url, model: "fake-model" });
  await page.goto(stack.url);
  await createIdeaNamed(page, TITLE, "Aprašymas.");
  return { page, local };
};

const browseCatalog = async (page: Page, stack: Stack): Promise<void> => {
  await openSettings(page, stack);
  await picker(page).click();
  await options(page).first().waitFor();
  const names = await options(page).locator("> span > span:first-child").allInnerTexts();
  check(
    "the first view shows only the verified models, the best one first",
    names.length === VERIFIED.length && names[0] === "Qwen3.5 9B",
    names.join(", "),
  );
  check(
    "they are in the recommended group of a strong computer",
    (await group(page, "Rekomenduojama tavo GPU").getByRole("button").count()) === VERIFIED.length,
  );
  await capture(page, "local-model-list");

  const search = page.getByLabel("Ieškoti lokalaus modelio");
  await search.fill("qwen");
  await option(page, "Qwen Huge Chat").waitFor();
  check(
    "a search groups the matches of the registry by their fit",
    (await group(page, "Telpa").getByText("Qwen Tiny Chat").count()) === 1 &&
      (await group(page, "Rizikinga").getByText("Qwen Huge Chat").count()) === 1,
  );
  check(
    "a found model keeps its badges",
    (await option(page, "Qwen3.5 4B").innerText()).includes("Įrenginyje") &&
      (await option(page, "Qwen Tiny Chat").innerText()).includes("Turėtų veikti"),
  );
  await capture(page, "local-model-search");
  await search.fill("vision");
  await option(page, "Small Vision").waitFor();
  check(
    "the word vision finds the models that understand images",
    (await option(page, "Qwen3.5 9B").count()) === 0 &&
      (await option(page, "Gemma 4 E4B").count()) === 1,
  );
  await page.keyboard.press("Escape");
};

const readParameters = async (page: Page): Promise<string> => {
  const title = page.locator("summary", { hasText: "Aptikti parametrai" });
  await title.click();
  return page.locator("details", { has: title }).innerText();
};

const downloadForJob = async (page: Page, stack: Stack, local: FakeLocal): Promise<void> => {
  await pick(page, stack, "Qwen3.5 9B");
  await openContextSection(page, stack);
  const label = await labelOf(page, JOBS.glossary);
  check("the button names the picked model", label.includes("Lokalus Qwen3.5 9B · 0 €"), label);

  const question = page.getByRole("alertdialog");
  await jobButton(page, JOBS.glossary).click();
  const text = await question.innerText();
  check("the first job asks for the download with its size", /4,7 GB/.test(text), text);
  await question.getByRole("button", { name: "Atšaukti" }).click();
  await question.waitFor({ state: "detached" });
  check("a refusal downloads and starts nothing", !local.loads.includes(QWEN_9B));

  local.delayMs = 1500;
  await jobButton(page, JOBS.glossary).click();
  await question.getByRole("button", { name: "Sutinku atsisiųsti" }).click();
  await page
    .getByRole("dialog")
    .getByText(/^Modelis atsisiunčiamas: \d+ %/)
    .first()
    .waitFor();
  check(
    "the open idea names the reason and shows no progress bar",
    (await page.getByRole("dialog").getByRole("progressbar").count()) === 0 &&
      (await jobButton(page, JOBS.glossary).isDisabled()),
  );
  await capture(page, "local-model-download");
  local.delayMs = 100;
  await waitUntil(page, () => local.calls.some(({ model }) => model === QWEN_9B));
  check(
    "after the download the job runs with the picked model",
    local.calls.some(({ model }) => model === QWEN_9B),
  );
  await page
    .getByText(/Terminų rinkimas baigtas/)
    .first()
    .waitFor();
};

const switchBack = async (page: Page, stack: Stack, local: FakeLocal): Promise<void> => {
  await pick(page, stack, "Qwen3.5 4B");
  await openContextSection(page, stack);
  const before = local.calls.length;
  await jobButton(page, JOBS.glossary).click();
  await waitUntil(page, () => local.calls.length > before);
  check(
    "a switch back to a downloaded model asks and downloads nothing",
    local.calls.at(-1)?.model === QWEN_4B && (await page.getByRole("alertdialog").count()) === 0,
  );
};

const failToLoad = async (page: Page, stack: Stack, local: FakeLocal): Promise<void> => {
  local.broken.set(QWEN_9B, LOAD_ERROR);
  await pick(page, stack, "Qwen3.5 9B");
  await openContextSection(page, stack);
  const loadsOf9B = () => local.loads.filter((id) => id === QWEN_9B).length;
  const before = loadsOf9B();
  await jobButton(page, JOBS.summary).click();
  const notice = page.locator("[data-sonner-toast]", { hasText: "nepavyko šiame įrenginyje" });
  await notice.waitFor();
  const text = await notice.innerText();
  check(
    "the notice tells the error and the model that is used now",
    text.includes(LOAD_ERROR) && text.includes("Dabar naudojamas „Qwen3.5 4B“"),
    text,
  );
  check("the button names the working model", (await labelOf(page, JOBS.topics)).includes("4B"));
  await capture(page, "local-model-failure");
  await jobButton(page, JOBS.topics).click();
  await waitUntil(page, () => local.loads.at(-1) === QWEN_4B);
  await page.reload();
  await page.waitForTimeout(1000);
  check("later jobs do not try the failed model", loadsOf9B() === before + 1, loadsOf9B());

  await openSettings(page, stack);
  await picker(page).click();
  const failed = await option(page, "Qwen3.5 9B").innerText();
  check(
    "the list marks the failed model with its error",
    failed.includes("nepavyko šiame įrenginyje") && failed.includes(LOAD_ERROR),
  );
  await page.keyboard.press("Escape");
};

const recoverAndDelete = async (page: Page, stack: Stack): Promise<void> => {
  await openSettings(page, stack);
  await page.evaluate(
    ([key, id]) => localStorage.setItem(key!, id!),
    [LOCAL_KEYS.runningLocalModel, QWEN_4B],
  );
  await page.reload();
  await page
    .getByText(/Naršyklės kortelė nustojo veikti/)
    .first()
    .waitFor();
  const name = (await picker(page).getAttribute("aria-label")) ?? "";
  check("a model that stopped the tab is replaced too", !name.includes("4B"), name);

  const advanced = page.getByRole("button", { name: "Išplėstiniai" });
  if ((await advanced.getAttribute("aria-expanded")) === "true") await advanced.click();
  const downloaded = page.locator("[data-slot=card]", {
    hasText: /Atsisiųsti modeliai · [\d,]+ MB/,
  });
  check("the basic settings show the size of the downloaded models", await downloaded.isVisible());
  await downloaded
    .getByRole("button", { name: /Pašalinti iš įrenginio/ })
    .first()
    .click();
  await page.getByText(/Atlaisvinta/).waitFor();
  check("a removal tells the freed size", true);
};

const useDesktop = async (stack: Stack): Promise<void> => {
  const { page, local } = await openApp(stack, { name: "local-desktop", downloaded: [QWEN_4B] });
  await browseCatalog(page, stack);
  const parameters = await readParameters(page);
  check("the settings show the graphics card", parameters.includes("nvidia lovelace"));
  await downloadForJob(page, stack, local);
  await switchBack(page, stack, local);
  await failToLoad(page, stack, local);
  await recoverAndDelete(page, stack);
};

const usePhone = async (stack: Stack): Promise<void> => {
  const { page, local } = await openApp(stack, {
    name: "local-phone",
    downloaded: [],
    device: { vendor: "", deviceMemory: 8 },
    context: { viewport: PHONE, userAgent: PHONE_AGENT, hasTouch: true, isMobile: true },
  });
  await openSettings(page, stack);
  check(
    "a hidden value is not guessed",
    (await readParameters(page)).includes("naršyklė neatskleidžia"),
  );
  await picker(page).click();
  const large = option(page, "Qwen3.5 9B");
  const text = await large.innerText();
  check(
    "a phone offers the 9B model with a risk and its reason",
    (await large.isEnabled()) && /Rizikinga/.test(text) && /baterija/.test(text),
    text.replaceAll("\n", " "),
  );
  await capture(page, "local-model-phone");
  await large.click();
  check("the pick itself asks nothing", (await page.getByRole("alertdialog").count()) === 0);
  await page.getByRole("button", { name: /^Atsisiųsti \(4,7 GB\)/ }).click();
  const question = page.getByRole("alertdialog");
  check(
    "the download warns once about the risk",
    (await question.innerText()).includes("baterija"),
  );
  await question.getByRole("button", { name: "Sutinku atsisiųsti" }).click();
  await page.getByText("Modelis paruoštas naudoti", { exact: true }).waitFor();
  await openContextSection(page, stack);
  await jobButton(page, JOBS.glossary).click();
  await waitUntil(page, () => local.calls.some(({ model }) => model === QWEN_9B));
  check(
    "later the app asks nothing more",
    local.calls.some(({ model }) => model === QWEN_9B) && (await question.count()) === 0,
  );
};

const useWithoutGpu = async (stack: Stack): Promise<void> => {
  const { page } = await openApp(stack, {
    name: "local-no-gpu",
    downloaded: [],
    device: { hasWebGpu: false },
  });
  await openSettings(page, stack);
  await page.getByText(/Lokalūs modeliai neveikia: naršyklė neturi WebGPU/).waitFor();
  await picker(page).click();
  const first = options(page).first();
  check(
    "without WebGPU each model names the reason",
    (await first.isDisabled()) &&
      (await first.innerText()).includes("Nepalaikoma: nėra WebGPU") &&
      (await group(page, "Nepalaikoma").count()) === 1,
  );
  await capture(page, "local-model-no-gpu");
  await page.keyboard.press("Escape");
  await openBlock(page, "Automatinis modelių parinkimas");
  await openContextSection(page, stack);
  const label = await labelOf(page, JOBS.glossary);
  check("Auto uses the cheap API", label.includes("Auto: Pigus"), label);
};

await runWithStack({ name: "local-models", portOffset: 11, hasRelay: false }, async (stack) => {
  await Promise.all([useDesktop(stack), usePhone(stack), useWithoutGpu(stack)]);
});
