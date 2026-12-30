/** Proves that a model download survives a bad network, a closed app and a full disk. */
import type { BrowserContext, Page } from "playwright";
import { embeddingModel } from "@/features/local/curated-models";
import { modelCache } from "@/features/local/local-model";
import {
  JOB,
  QWEN_4B,
  QWEN_9B,
  TITLE,
  advance,
  agreeToDownload,
  cancelButton,
  card,
  checkText,
  chip,
  focusedLabel,
  goToBoard,
  openApp,
  openModels,
  pickLargeModel,
  picker,
  progressbars,
} from "./download-page";
import type { FakeLocal, ScriptedDownload } from "./fake-local";
import { check, createCamera, DESKTOP, PHONE } from "./harness";
import { button, openInternalPart } from "./page-actions";
import { runWithStack, type Stack } from "./stack";

const NETWORK_LOSS = { error: "lost", stage: "network" } as const;
const FEW_RETRIES_MS = 25_000;
const capture = await createCamera();

const repairItself = async (page: Page, context: BrowserContext, local: FakeLocal) => {
  const script = local.download!;
  await advance(page, script, 0.3);
  script.failure = NETWORK_LOSS;
  await card(page).getByText("Ryšys nutrūko, bandoma iš naujo…").waitFor();
  check("a short loss keeps the percent", (await card(page).innerText()).includes("30 %"));
  await capture(page, "download-reconnecting", card(page));
  script.failure = null;
  await advance(page, script, 0.325);
  await card(page).getByText(/^32 %/).waitFor();
  check("a short loss repairs itself", true, `${local.attempts.length} attempts`);
  await context.setOffline(true);
  script.failure = NETWORK_LOSS;
  await card(page).getByText("Nėra interneto. Tęsis savaime").waitFor();
  const before = local.attempts.length;
  script.failure = null;
  await page.waitForTimeout(3000);
  check("without a network it only waits", local.attempts.length === before);
  await context.setOffline(false);
  await advance(page, script, 0.4);
  await card(page).getByText(/^40 %/).waitFor();
  check("it goes on by itself when the network is back", true);
};

const askAfterRetries = async (page: Page, script: ScriptedDownload): Promise<void> => {
  await goToBoard(page);
  await chip(page).waitFor();
  script.failure = NETWORK_LOSS;
  await page.locator("[data-download-chip=stopped]").waitFor({ timeout: FEW_RETRIES_MS });
  check(
    "a lost download shows in the chip and blocks nothing",
    (await page.locator("[data-sonner-toast], [role=alertdialog]").count()) === 0 &&
      (await page.getByRole("link", { name: TITLE, exact: true }).isVisible()),
    await chip(page).innerText(),
  );
  await chip(page).click();
  await card(page).getByRole("button", { name: "Tęsti" }).waitFor();
  await openInternalPart(page, "Vidinis kontekstas");
  const isWorking = await button(page, JOB).isEnabled();
  check("local jobs go back to the model that works", isWorking);
  const text = (await card(page).innerText()).replaceAll("\n", " ");
  check(
    "the card tells the reason, the stored size and the model in use",
    /Ryšys nutrūko.*Įrenginyje liko 1,9 GB iš 4,7 GB\..*Toliau naudojamas „Qwen3.5 4B“/.test(text),
    text.replaceAll("\n", " "),
  );
  await checkText(page, "interrupted");
  await card(page).scrollIntoViewIfNeeded();
  await capture(page, "download-interrupted", card(page));
  script.failure = null;
};

const continueAndCancel = async (page: Page, script: ScriptedDownload): Promise<void> => {
  await card(page).getByRole("button", { name: "Tęsti" }).click();
  await cancelButton(page).waitFor();
  const share = Number(await progressbars(page).getAttribute("aria-valuenow"));
  check("continue starts from the stored bytes", share >= 40, `${share} %`);
  await advance(page, script, 0.5);
  await cancelButton(page).click();
  await card(page)
    .getByText(/^Atsisiuntimas atšauktas\. Įrenginyje liko 2,4 GB/)
    .waitFor();
  check(
    "cancel keeps the part, tells its size and keeps the keyboard in the card",
    (await focusedLabel(page)) === "Modelio „Qwen3.5 9B“ failai",
    (await card(page).innerText()).replaceAll("\n", " "),
  );
  await capture(page, "download-cancelled", card(page));
};

const closeTheApp = async (page: Page, context: BrowserContext, stack: Stack): Promise<void> => {
  await card(page).getByRole("button", { name: "Tęsti" }).click();
  await cancelButton(page).waitFor();
  await page.waitForTimeout(700);
  const other = await context.newPage();
  await openModels(other, stack);
  await other.getByText("Atsisiunčiama kitame lange.").waitFor();
  check("another tab does not call it interrupted", true);
  await other.close();
  let hasWarning = false;
  page.on("dialog", (dialog) => {
    hasWarning = true;
    void dialog.accept();
  });
  await page.reload();
  await card(page)
    .getByText(/^Atsisiuntimas nutrūko, kai programėlė buvo uždaryta/)
    .waitFor();
  check(
    "a reload loses nothing, so it does not warn, and the card tells what happened",
    !hasWarning && (await card(page).getByRole("button", { name: "Tęsti" }).isVisible()),
    (await card(page).innerText()).replaceAll("\n", " "),
  );
};

const failAndRetry = async (page: Page, script: ScriptedDownload): Promise<void> => {
  script.failure = { error: "Quota exceeded", stage: "storage" };
  await card(page).getByRole("button", { name: "Tęsti" }).click();
  const retry = card(page).getByRole("button", { name: "Bandyti dar kartą" });
  await retry.waitFor();
  const text = (await card(page).innerText()).replaceAll("\n", " ");
  check("a failure has a plain reason", text.includes("neužteko vietos modelio failams"), text);
  const active = await picker(page).getAttribute("aria-label");
  check("the working model stays active", active === "Lokalus modelis: Qwen3.5 4B", active);
  await capture(page, "download-failed", card(page));
  Object.assign(script, { failure: null, share: 1, isDone: true });
  await retry.click();
  await card(page).getByText("Modelis paruoštas naudoti").waitFor();
  await capture(page, "download-finished", card(page));
  const chosen = await picker(page).getAttribute("aria-label");
  check(
    "after the retry the chosen model is active",
    chosen === "Lokalus modelis: Qwen3.5 9B",
    chosen,
  );
};

const deletePart = async (page: Page, script: ScriptedDownload): Promise<void> => {
  Object.assign(script, { share: 0.5, isDone: false });
  await agreeToDownload(page, embeddingModel.name);
  const small = card(page, embeddingModel.name);
  await small.getByText(/^50 %/).waitFor();
  await small.getByRole("button", { name: /^Atšaukti/ }).click();
  await small.getByRole("button", { name: /^Ištrinti \(64,4 MB\)/ }).click();
  await small.getByRole("button", { name: /^Atsisiųsti/ }).waitFor();
  const caches = await page.evaluate(() => window.caches.keys());
  check(
    "a partial download can be deleted, and the other models stay",
    !caches.includes(modelCache(embeddingModel.id)) &&
      caches.includes(modelCache(QWEN_4B)) &&
      caches.includes(modelCache(QWEN_9B)),
  );
};

/** On a phone the list of the downloaded models is above the card, and the end adds a row to it. */
const finishOnPhone = async (page: Page, script: ScriptedDownload): Promise<void> => {
  await page.setViewportSize(PHONE);
  Object.assign(script, { share: 0.2, isDone: false });
  const small = card(page, embeddingModel.name);
  await small.evaluate((element) => element.scrollIntoView({ block: "center" }));
  const top = async (): Promise<number> => (await small.boundingBox())!.y;
  const before = await top();
  await agreeToDownload(page, embeddingModel.name);
  await small.getByText(/^20 %/).waitFor();
  const during = await top();
  Object.assign(script, { share: 1, isDone: true });
  await small.getByText("Modelis paruoštas naudoti").waitFor();
  await page.waitForTimeout(300);
  const after = await top();
  const places = [before, during, after];
  const isStill = places.every((place) => Math.abs(place - before) <= 1);
  check("phone: the card stays in place from start to end", isStill, places.join(" -> "));
  await page.setViewportSize(DESKTOP);
};

const useBadNetwork = async (stack: Stack): Promise<void> => {
  const { context, page, local, script } = await openApp(stack, "download-network");
  await openModels(page, stack);
  await pickLargeModel(page);
  await agreeToDownload(page);
  await repairItself(page, context, local);
  await askAfterRetries(page, script);
  await continueAndCancel(page, script);
  await closeTheApp(page, context, stack);
  await failAndRetry(page, script);
  await deletePart(page, script);
  await finishOnPhone(page, script);
};

await runWithStack({ name: "download-network", portOffset: 17, hasRelay: false }, useBadNetwork);
