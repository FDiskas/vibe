import type { Page } from "playwright";

export const button = (page: Page, name: string | RegExp) =>
  page.getByRole("button", { name }).first();

export const section = async (page: Page, name: string): Promise<void> => {
  const trigger = page.locator("h3 button", { hasText: name }).first();
  if ((await trigger.getAttribute("aria-expanded")) === "false") await trigger.click();
};

export const typeInEditor = async (page: Page, label: string, text: string): Promise<void> => {
  await page.getByRole("textbox", { name: label }).first().click();
  await page.keyboard.type(text);
};

export const createIdeaNamed = async (page: Page, title: string, text = ""): Promise<void> => {
  await button(page, "Nauja idėja").click();
  await page.getByLabel("Pavadinimas").fill(title);
  if (text) await typeInEditor(page, "Aprašymas", text);
  await page.getByRole("button", { name: "Sukurti" }).click();
  await page.getByRole("dialog").waitFor({ state: "detached" });
  await page.getByRole("link", { name: title }).waitFor();
};

/** Looks at the open dialog in each frame. The returned function tells in how many frames it was gone. */
export const watchDialog = async (page: Page): Promise<() => Promise<number>> => {
  const watch = await page.evaluateHandle(() => {
    const dialog = document.querySelector("[role=dialog]");
    const state = { framesGone: 0, isWatching: true };
    const look = (): void => {
      const isShown = dialog?.isConnected && dialog.getClientRects().length > 0;
      if (!isShown) state.framesGone += 1;
      if (state.isWatching) requestAnimationFrame(look);
    };
    look();
    return state;
  });
  return () =>
    watch.evaluate((state) => {
      state.isWatching = false;
      return state.framesGone;
    });
};
