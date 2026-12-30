/** Proves that a board with the seven old statuses opens with four columns and loses nothing. */
import path from "node:path";
import type { Page } from "playwright";
import backup from "./fixtures/seven-status-backup.json";
import { check, createCamera, newDevice } from "./harness";
import { button, chooseAction, statusButton } from "./page-actions";
import { runWithStack, type Stack } from "./stack";

const BACKUP_FILE = path.join(import.meta.dir, "fixtures/seven-status-backup.json");
const URL_BADGE = "Įgyvendinama";
const FINDING = "Įgyvendinti galima.";
const COLUMNS = {
  Idėja: ["Sena Idėja"],
  Klausimai: ["Sena Klausimai"],
  Paruošta: ["Sena Paruošta", "Sena Analizuojama", "Sena Įgyvendinama"],
  Baigta: ["Sena Baigta"],
};
const capture = await createCamera();

const idOf = (title: string): string => backup.tables.idea.find((idea) => idea.title === title)!.id;
const card = (page: Page, title: string) =>
  page.getByRole("listitem").filter({ has: page.getByRole("link", { name: title }) });
const notice = (page: Page) => page.getByRole("complementary", { name: "Lentos pakeitimai" });

const importOldBackup = async (page: Page, url: string): Promise<void> => {
  await page.goto(`${url}/settings/data`);
  await page.locator('input[accept*="json"]').setInputFiles(BACKUP_FILE);
  await page.getByRole("dialog").getByRole("button", { name: "Atkurti" }).click();
  await page.getByText(/Atkurta įrašų/).waitFor();
  await page.goto(url);
  await page.getByRole("link", { name: "Sena Idėja" }).waitFor();
};

const readBoard = (page: Page) =>
  page
    .locator("[data-column-pager] section")
    .evaluateAll((columns) =>
      columns.map((column) => [
        column.querySelector("h2")!.textContent,
        [...column.querySelectorAll("li a[href^='/idea/']")].map(({ textContent }) => textContent),
      ]),
    );

const lookAtBoard = async (page: Page): Promise<void> => {
  const board = await readBoard(page);
  check(
    "every old status has its place in four columns",
    JSON.stringify(Object.fromEntries(board)) === JSON.stringify(COLUMNS) && board.length === 4,
    JSON.stringify(board),
  );
  await card(page, "Sena Įgyvendinama")
    .getByRole("button", { name: URL_BADGE, exact: true })
    .click();
  const link = page.getByRole("link", { name: "https://example.com/" });
  await link.waitFor();
  check("the mark of a ready idea opens the link", true);
  await page.keyboard.press("Escape");
  await link.waitFor({ state: "detached" });
  check(
    "a finished idea has no mark that contradicts it",
    (await card(page, "Sena Baigta")
      .getByRole("button", { name: URL_BADGE, exact: true })
      .count()) === 0,
  );
  await capture(page, "migrated-board");
};

const readFinishedIdea = async (page: Page, url: string): Promise<void> => {
  await page.goto(`${url}/idea/${idOf("Sena Baigta")}`);
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("link", { name: "https://example.com/" }).waitFor();
  check(
    "a finished idea keeps its link and its open verification item",
    await dialog.getByRole("button", { name: "Sutvarkyti likusius punktus (1)" }).isVisible(),
  );
};

const readOldResults = async (page: Page, { url, ai }: Stack): Promise<void> => {
  for (const title of ["Sena Analizuojama", "Sena Įgyvendinama", "Sena Atšaukta"]) {
    await page.goto(`${url}/idea/${idOf(title)}`);
    await chooseAction(page, "Analizė ir technologijos");
    await page.getByText(FINDING).first().waitFor();
  }
  await page.reload();
  await page.getByText(FINDING).first().waitFor();
  check("old analysis results are readable without a request", ai.requests.length === 0);
};

const followOldLinks = async (page: Page, url: string): Promise<void> => {
  const id = idOf("Sena Analizuojama");
  await page.goto(`${url}/idea/${id}/analyzing`);
  await page.getByRole("dialog", { name: "Sena Analizuojama" }).waitFor();
  check("a link to an old status opens the idea", page.url() === `${url}/idea/${id}`, page.url());
  await page.goto(`${url}/archive`);
  await page.getByRole("link", { name: "Sena Atšaukta" }).waitFor();
  check("the old address of the archive still opens it", true);
  await page.goto(`${url}/settings/appearance`);
  await page.getByRole("heading", { name: "Nustatymai" }).waitFor();
  check("a link to an old settings page opens the settings", page.url().endsWith("/settings/ai"));
};

const useNotice = async (page: Page, url: string): Promise<void> => {
  await page.goto(url);
  await notice(page).getByRole("link", { name: "Atverti archyvą" }).click();
  await page.getByRole("link", { name: "Sena Atšaukta" }).waitFor();
  check("the notice leads to the archive", new URL(page.url()).pathname === "/archyvas");
  await capture(page, "migrated-archive");
  await page.goto(url);
  await notice(page).getByRole("button", { name: "Uždaryti pranešimą" }).click();
  await notice(page).waitFor({ state: "detached" });
  await page.reload();
  await page.getByRole("link", { name: "Sena Idėja" }).waitFor();
  check("a closed notice does not come back", (await notice(page).count()) === 0);
};

const restoreFromArchive = async (page: Page): Promise<void> => {
  await page.getByRole("link", { name: "Archyvas (1)" }).click();
  await button(page, "Grąžinti").click();
  await page.getByText("Archyvas tuščias").waitFor();
  await page.locator("[data-sonner-toast]").getByRole("button", { name: "Atšaukti" }).click();
  await page.getByRole("link", { name: "Sena Atšaukta" }).waitFor();
  check("a restore can be undone", true);
  await button(page, "Grąžinti").click();
  await page.getByText("Archyvas tuščias").waitFor();
  await page.getByRole("link", { name: "Lenta" }).click();
  await page.getByRole("link", { name: "Archyvas (0)" }).waitFor();
  await page.getByRole("link", { name: "Sena Atšaukta" }).click();
  await statusButton(page, "Paruošta").waitFor();
  check(
    "a restored idea keeps its link",
    await page
      .getByRole("dialog")
      .getByRole("button", { name: URL_BADGE, exact: true })
      .isVisible(),
  );
};

await runWithStack({ name: "migration", portOffset: 14, hasRelay: false }, async (stack) => {
  const { page } = await newDevice(stack.browser, "migration");
  await page.goto(stack.url);
  await button(page, "Nauja idėja").waitFor();
  check("a new board has no notice about old columns", (await notice(page).count()) === 0);
  await importOldBackup(page, stack.url);
  await lookAtBoard(page);
  await readFinishedIdea(page, stack.url);
  await readOldResults(page, stack);
  await followOldLinks(page, stack.url);
  await useNotice(page, stack.url);
  await restoreFromArchive(page);
});
