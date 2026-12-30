/** Proves that one account works on several browsers, with and without the relay. */
import type { Page } from "playwright";
import { createImage } from "./create-image";
import { check, createCamera, newDevice, PHONE } from "./harness";
import { button, closeIdea, createIdeaNamed, openIdea } from "./page-actions";
import { runWithStack, type Stack } from "./stack";
import { openTab } from "./wizard-actions";

const TITLE = "Bendra idėja";
const SYNC_TIMEOUT = 20_000;
/** Evolu waits longer after each failed attempt to reach the relay. */
const RECONNECT_TIMEOUT = 45_000;
const IMAGE_WIDTH = 1600;
const KEY = "sk-e2e-sync-1234567890abcdef";
const capture = await createCamera();

const waitForSync = (page: Page, state: string) =>
  page.locator(`[data-sync="${state}"]`).waitFor({ timeout: SYNC_TIMEOUT });

const prepareFirst = async ({ browser, url }: Stack): Promise<Page> => {
  const { page } = await newDevice(browser, "first");
  await page.goto(url);
  await createIdeaNamed(page, TITLE);
  await openIdea(page, TITLE);
  await openTab(page, "Visa idėja");
  await page
    .locator('input[type="file"]')
    .first()
    .setInputFiles({
      name: "eskizas.png",
      mimeType: "image/png",
      buffer: await createImage(browser, IMAGE_WIDTH, 900),
    });
  await page
    .getByRole("img", { name: /eskizas/ })
    .first()
    .waitFor();
  // A page load could stop the image while it is still being stored.
  await closeIdea(page);
  await page.getByRole("link", { name: "Nustatymai" }).click();
  await page.locator("#provider").click();
  await page.getByRole("option", { name: "OpenAI", exact: true }).click();
  await page.getByLabel("API raktas").fill(KEY);
  await page.getByRole("button", { name: "Įrašyti" }).last().click();
  await page.locator("code", { hasText: "••••" }).waitFor();
  await waitForSync(page, "Synced");
  return page;
};

const readMnemonic = async (page: Page, url: string): Promise<string> => {
  await page.goto(`${url}/settings/data`);
  await button(page, "Rodyti frazę").click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Rodyti" }).click();
  return page.getByTestId("mnemonic").innerText();
};

const restoreOnSecond = async ({ browser, url }: Stack, mnemonic: string): Promise<Page> => {
  const { page } = await newDevice(browser, "second");
  await page.goto(`${url}/settings/data`);
  await page.getByLabel(/Atkūrimo frazė/).fill(mnemonic);
  await button(page, "Atverti paskyrą").click();
  await page.getByRole("link", { name: TITLE }).first().click({ timeout: SYNC_TIMEOUT });
  await openTab(page, "Visa idėja");
  await page
    .getByRole("button", { name: "Atidaryti „eskizas.png“" })
    .click({ timeout: SYNC_TIMEOUT });
  const image = page.getByRole("dialog", { name: "eskizas.png" }).getByRole("img");
  await image.waitFor({ timeout: SYNC_TIMEOUT });
  const width = await image.evaluate((element: HTMLImageElement) =>
    element.decode().then(() => element.naturalWidth),
  );
  check(
    "1 a second browser gets the idea and the full image",
    width === IMAGE_WIDTH,
    `${width}px wide`,
  );
  await page.goto(`${url}/settings/ai`);
  const key = await page.locator("code", { hasText: "••••" }).innerText({ timeout: SYNC_TIMEOUT });
  check("sync carries the API key to the second browser", key.endsWith("cdef"), key);
  return page;
};

const pairPhone = async ({ browser, url }: Stack, owner: Page): Promise<void> => {
  await owner.goto(`${url}/settings/data`);
  await button(owner, "Rodyti QR kodą").click();
  await capture(owner, "pairing");
  const link = await owner.locator("code", { hasText: "#p=" }).innerText();
  const { page } = await newDevice(browser, "phone", {
    viewport: PHONE,
    hasTouch: true,
    isMobile: true,
  });
  await page.goto(link);
  await page.getByRole("link", { name: TITLE }).first().tap({ timeout: SYNC_TIMEOUT });
  await openTab(page, "Visa idėja");
  await page
    .getByRole("img", { name: /eskizas/ })
    .first()
    .waitFor({ timeout: SYNC_TIMEOUT });
  check("QR link opens the account on a phone", true, `${link.length} characters`);
  check("QR link leaves no code in the address", !page.url().includes("#p="));
  const { page: late } = await newDevice(browser, "reused link");
  await late.goto(link);
  await late.getByRole("alert").first().waitFor();
  check("QR link works only once", true, await late.getByRole("alert").first().innerText());
};

const workOffline = async (stack: Stack, first: Page, second: Page): Promise<void> => {
  await Promise.all([first.goto(stack.url), second.goto(stack.url)]);
  await Promise.all([waitForSync(first, "Synced"), waitForSync(second, "Synced")]);
  await stack.stopRelay();
  await waitForSync(first, "Disconnected");
  check("2 a stopped relay shows as disconnected", true);
  await createIdeaNamed(first, "Sukurta be ryšio");
  await first.reload();
  await first.getByRole("link", { name: "Sukurta be ryšio" }).first().waitFor();
  check("2 the app works and keeps data without the relay", true);
  await stack.startRelay();
  await second
    .getByRole("link", { name: "Sukurta be ryšio" })
    .first()
    .waitFor({ timeout: RECONNECT_TIMEOUT });
  check("2 offline work syncs when the relay returns", true);
};

await runWithStack({ name: "devices", portOffset: 1 }, async (stack) => {
  const first = await prepareFirst(stack);
  const mnemonic = await readMnemonic(first, stack.url);
  const [second] = await Promise.all([restoreOnSecond(stack, mnemonic), pairPhone(stack, first)]);
  await workOffline(stack, first, second);
});
