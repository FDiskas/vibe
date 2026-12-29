/** Checks the text editor with pasted content, and that an open app moves to a new deployment. */
import { rm } from "node:fs/promises";
import path from "node:path";
import { $ } from "bun";
import type { Page } from "playwright";
import { check, createCamera, newDevice, outDir } from "./harness";
import { button, createIdeaNamed, section } from "./page-actions";
import { runWithStack, type Stack } from "./stack";

const NEXT_DIST = path.join(outDir, "next-dist");
const UPDATE_TIMEOUT = 20_000;
const PASTED = `<h2>Kainos</h2><p style="text-align:center;color:red">Viduryje</p>
<table><tr><th>Planas</th><th style="text-align:right">Kaina</th></tr><tr><td>Bazinis</td><td style="text-align:right">10 €</td></tr></table>
<script>window.hacked = true</script><img src=x onerror="window.hacked = true">`;
const capture = await createCamera();

const pasteHtml = (page: Page, html: string) =>
  page.getByRole("textbox", { name: "Aprašymas" }).evaluate((element, content) => {
    const clipboardData = new DataTransfer();
    clipboardData.setData("text/html", content);
    clipboardData.setData("text/plain", "Kainos");
    element.dispatchEvent(
      new ClipboardEvent("paste", {
        clipboardData,
        bubbles: true,
        cancelable: true,
      }),
    );
  }, html);

const editText = async (page: Page): Promise<void> => {
  await createIdeaNamed(page, "Redaktorius");
  await page.getByRole("link", { name: "Redaktorius" }).click();
  await button(page, "Redaguoti").click();
  const editor = page.getByRole("textbox", { name: "Aprašymas" });
  await editor.click();
  await pasteHtml(page, PASTED);
  await editor.locator("table").waitFor();
  await page.keyboard.press("Control+End");
  await page.keyboard.press("Enter");
  await capture(page, "editor");
  await page.reload();
  await section(page, "Aprašymas");
  await editor.locator("table").waitFor();
  check("an unsaved text survives a reload", true);
  await page.getByRole("button", { name: "Įrašyti", exact: true }).first().click();
  const view = page.locator(".markdown").first();
  await view.locator("table").waitFor();
  const align = await view
    .locator("td")
    .last()
    .evaluate((cell) => getComputedStyle(cell).textAlign);
  check("a pasted table keeps its alignment", /right|end/.test(align), align);
  const center = await view
    .getByText("Viduryje")
    .evaluate((text) => getComputedStyle(text).textAlign);
  check("a pasted paragraph keeps its alignment", center === "center", center);
  check("pasted scripts do not run", !(await page.evaluate(() => "hacked" in window)));
  await capture(page, "editor-saved");
};

const moveByMenu = async (page: Page, url: string): Promise<void> => {
  await page.goto(url);
  await button(page, /Idėjos „Redaktorius“ veiksmai/).focus();
  await page.keyboard.press("Enter");
  await page.getByRole("menuitem", { name: "Atšaukta" }).press("Enter");
  await page.getByText("Perkelta į „Atšaukta“").waitFor();
  await page.getByRole("button", { name: "Atšaukti" }).last().click();
  await page.getByText("Perkelta į „Atšaukta“").waitFor({ state: "hidden" });
  await page.getByRole("link", { name: "Redaktorius" }).click();
  const status = await page.getByRole("combobox", { name: "Būsena" }).innerText();
  check("the keyboard moves a card and undo returns it", status.includes("Idėja"), status);
  await page.keyboard.press("Escape");
};

const deleteAndRestore = async (page: Page): Promise<void> => {
  await button(page, /Idėjos „Redaktorius“ veiksmai/).click();
  await page.getByRole("menuitem", { name: "Į šiukšlinę" }).click();
  await page.getByRole("link", { name: "Redaktorius" }).waitFor({ state: "detached" });
  await page.getByRole("button", { name: "Atšaukti" }).last().click();
  await page.getByRole("link", { name: "Redaktorius" }).waitFor();
  check("undo brings a deleted idea back", true);
};

const updateDeployment = async ({ deploy, url }: Stack, page: Page): Promise<void> => {
  await page.goto(url);
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => undefined));
  await $`bun run build`.env({ ...process.env, DIST_DIR: NEXT_DIST }).quiet();
  await deploy(NEXT_DIST);
  const reloaded = page.waitForEvent("load", { timeout: UPDATE_TIMEOUT });
  await page.evaluate(() => window.dispatchEvent(new Event("online")));
  await reloaded;
  const { buildId } = await Bun.file(path.join(NEXT_DIST, "build.json")).json();
  await page.getByRole("link", { name: "Redaktorius" }).waitFor();
  const worker = await page.evaluate(() =>
    performance
      .getEntriesByType("resource")
      .map(({ name }) => name)
      .find((name) => name.includes("/evolu/")),
  );
  const caches = await page.evaluate(() => window.caches.keys());
  check(
    "an open app loads the workers of the new deployment",
    worker?.includes(buildId) ?? false,
    worker,
  );
  check(
    "the cache of the old deployment is gone",
    caches.length === 1 && caches[0]!.includes(buildId),
    caches,
  );
};

await runWithStack({ name: "editor", portOffset: 2 }, async (stack) => {
  const { page } = await newDevice(stack.browser, "editor");
  await page.goto(stack.url);
  await button(page, "Pradėti be DI").click();
  await page.getByRole("dialog", { name: "Prieiga prie DI" }).waitFor();
  await page.keyboard.press("Escape");
  await editText(page);
  await moveByMenu(page, stack.url);
  await deleteAndRestore(page);
  await updateDeployment(stack, page);
  await rm(NEXT_DIST, { recursive: true, force: true });
});
