import type { Page } from "playwright";
import type { DebugEntry } from "@/features/debug-log/entry";
import type { Backup } from "@/features/backup/backup";
import { check, createCamera, newDevice, DESKTOP } from "./harness";
import {
  button,
  createIdeaNamed,
  openAdvancedSettings,
  openBlock,
  openIdea,
  openModelList,
  setLevel,
} from "./page-actions";
import { runWithStack } from "./stack";
import { openTab } from "./wizard-actions";

const capture = await createCamera();
const title = "Bandomoji idėja";
const key = "test-key-not-a-standard-format";
const planted = "sk-proj-secret-9876543210";
const invalid = "  bad JSON from router  \n";
const comparison = "replay-only-content";

async function backup(page: Page, url: string) {
  await page.goto(url + "/settings/data");
  const download = page.waitForEvent("download");
  await button(page, "Atsisiųsti kopiją").click();
  const text = await Bun.file(await (await download).path()).text();
  check(
    "backup excludes raw debug fields, prompts and replay answers",
    !["rawResponse", invalid.trim(), "You are Amber", comparison, key].some((marker) =>
      text.includes(marker),
    ),
  );
  return (JSON.parse(text) as Backup).tables;
}

await runWithStack({ name: "debug-log", portOffset: 7 }, async ({ ai, browser, url }) => {
  const { page } = await newDevice(browser, "debug");
  ai.delayMs = 80;
  await page.goto(url);
  await page.goto(url + "/settings/ai");
  await page.locator("#provider").click();
  await page.getByRole("option", { name: /suderinamas/i }).click();
  await page.getByLabel("Adresas").fill(ai.url);
  await page.getByLabel("API raktas").fill(key);
  await page.getByRole("button", { name: "Įrašyti" }).last().click();
  await openModelList(page);
  await button(page, "fake-model").click();
  await openBlock(page, "Modelis kiekvienam darbui");
  await page.locator("#cheap-model").fill("second-model");
  await page.locator("#cheap-model").blur();
  await page.locator("summary", { hasText: "Tarifai" }).click();
  const forms = page.locator("form").filter({ hasText: "Išsaugoti tarifus" });
  await forms.nth(1).waitFor();
  for (const form of await forms.all()) {
    for (const input of await form.locator("input").all()) await input.fill("10");
    await form.locator("button").click();
  }
  for (let i = 1; i <= 8; i++) {
    ai.nextAnswer = "probe-" + i;
    const sent = page.waitForResponse(
      (response) =>
        response.url() === ai.url + "/chat/completions" && response.request().method() === "POST",
    );
    await button(page, "Tikrinti ryšį").click();
    await sent;
    await page.getByText("Ryšys veikia", { exact: true }).waitFor();
  }
  ai.failNext("Provider failure " + planted + " " + key + " Authorization: Bearer oauth-planted");
  await button(page, "Tikrinti ryšį").click();
  await page.getByText("Ryšys neveikia", { exact: true }).waitFor();
  // Only the requests of the test may be in the log.
  await setLevel(page, url, "Išjungta");
  await page.goto(url);
  await createIdeaNamed(page, title, "R".repeat(500));
  await openIdea(page, title);
  await openTab(page, "Aptarimas");
  ai.nextAnswer = invalid;
  await button(page, "Gauti Amber nuomonę").click();
  const retry = button(page, "Bandyti dar kartą");
  await retry.waitFor();
  check("a bad paid answer is not paid for again by itself", ai.requests.length === 10);
  await retry.click();
  await page
    .getByText(/Idėja verta dėmesio\. Panašių/)
    .first()
    .waitFor();
  const before = await backup(page, url);
  await page.goto(url + "/settings/ai");
  await openAdvancedSettings(page);
  await button(page, "DI užklausų žurnalas").waitFor();
  await page.reload();
  const log = button(page, "DI užklausų žurnalas");
  check("collapsed after reload", (await log.getAttribute("aria-expanded")) === "false");
  await log.click();
  const rows = page.locator("#debug-entries li > button");
  await rows.first().waitFor();
  check(
    "ten rows after eleven real calls",
    ai.requests.length === 11 && (await rows.count()) === 10,
    ai.requests.length,
  );

  const copy = async (): Promise<DebugEntry> => {
    await button(page, "Kopijuoti debug įrašą").click();
    const text = await page.evaluate(() => navigator.clipboard.readText());
    return JSON.parse(text);
  };
  const entries: DebugEntry[] = [];
  for (const row of await rows.all()) {
    await row.click();
    entries.push(await copy());
  }
  const [success, unreadable, failed] = entries;
  const serialized = JSON.stringify(entries);
  check(
    "evicts first, retains 2–8 newest first",
    entries
      .slice(3)
      .map((e) => e.response)
      .join(",") === "probe-8,probe-7,probe-6,probe-5,probe-4,probe-3,probe-2",
  );
  check(
    "failed call and planted secrets",
    failed?.status === "failed" &&
      !!failed.error?.includes("Provider failure") &&
      ![key, planted, "oauth-planted", "Authorization:"].some((s) => serialized.includes(s)),
  );
  check(
    "a failed answer keeps unparsed text and reason",
    unreadable?.status === "failed" &&
      unreadable.response === invalid &&
      unreadable.validation === "invalid" &&
      !!unreadable.nextReason,
  );
  check(
    "copied JSON has exact prompt, response body, tokens, cost and title",
    success?.ideaTitle === title &&
      success.prompt.user === ai.requests[10]?.user &&
      success.prompt.system === ai.requests[10]?.system &&
      JSON.parse(success.rawResponse).choices[0].message.content === success.response &&
      success.usage?.cached === 512 &&
      success.usage.reasoning === 40 &&
      success.cost === 0.0152,
  );
  await rows.first().click();
  await page.getByLabel("Pakartojimo pakopa").selectOption("cheap");
  ai.nextAnswer = JSON.stringify({ reply: comparison, proposedDescription: "new proposal" });
  await button(page, "Pakartoti").click();
  const question = page.getByRole("alertdialog");
  const text = await question.innerText();
  check(
    "a paid replay asks first, with the tier, the model and the price",
    ai.requests.length === 11 && /Pigus.*second-model.*apie 0,0152 €/s.test(text),
    text.replaceAll("\n", " "),
  );
  await question.getByRole("button", { name: "Pakartoti" }).click();
  const original = page.locator('pre[aria-label="Pradinis atsakymas"]');
  const repeated = page.locator('pre[aria-label="Pakartotas atsakymas"]');
  await repeated.waitFor();
  const replay = await copy();
  check(
    "one fresh request to cheap, identical prompt",
    ai.requests.length === 12 &&
      ai.requests[11]?.model === "second-model" &&
      ai.requests[11]?.user === success?.prompt.user &&
      ai.requests[11]?.system === success?.prompt.system,
  );
  check(
    "both responses side by side, with cost",
    (await original.boundingBox())!.x < (await repeated.boundingBox())!.x &&
      (await original.textContent()) === success?.response &&
      (await repeated.textContent())?.includes(comparison) === true &&
      replay.replayOf === success?.id &&
      replay.cost === 0.0152 &&
      replay.status === "success",
  );
  await original.scrollIntoViewIfNeeded();
  await capture(page, "debug-comparison");
  for (const width of [320, 390]) {
    await page.setViewportSize({ width, height: 844 });
    const overflow = await page
      .locator("main, #debug-entries, pre:visible")
      .evaluateAll((nodes) => nodes.some((n) => n.scrollWidth > n.clientWidth));
    check("no horizontal overflow at " + width, !overflow);
  }
  await page.setViewportSize(DESKTOP);
  const after = await backup(page, url);
  check(
    "only one billing row added",
    after.jobLog?.length === (before.jobLog?.length ?? 0) + 1 &&
      after.jobLog.some(
        (row) => row.jobKind === "replay" && JSON.parse(String(row.callsJson))[0].cost === 0.0152,
      ),
  );
  check(
    "all idea data unchanged",
    JSON.stringify({ ...before, jobLog: null }) === JSON.stringify({ ...after, jobLog: null }),
  );
  await page.locator('[data-sync="Synced"]').waitFor({ timeout: 20000 });
  await button(page, "Rodyti frazę").click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Rodyti" }).click();
  const phrase = await page.getByTestId("mnemonic").innerText();
  const { page: second } = await newDevice(browser, "synced");
  await second.goto(url);
  await second.goto(url + "/settings/data");
  await second.getByLabel(/Atkūrimo frazė/).fill(phrase);
  await button(second, "Atverti paskyrą").click();
  await second.getByRole("link", { name: title }).first().waitFor({ timeout: 20000 });
  await second.goto(url + "/settings/ai");
  await openBlock(second, "DI užklausų žurnalas");
  await second.getByText("Įrašų dar nėra.").waitFor();
  check("second device synced idea without debug entries", true);
  await page.goto(url + "/settings/ai");
  await log.click();
  await button(page, "Išvalyti logą").click();
  await page
    .getByRole("alertdialog")
    .getByRole("button", { name: "Išvalyti", exact: true })
    .click();
  await page.getByText("Įrašų dar nėra.").waitFor();
  check("confirmed clearing", true);
});
