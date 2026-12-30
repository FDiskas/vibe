/** Proves the same strip on an idea that exists, on comments, on findings and on a phone. */
import type { Page } from "playwright";
import { check, createCamera, newDevice, PHONE, waitForAnimations } from "./harness";
import {
  checkGeometry,
  checkNames,
  CORRUPT,
  focusedLabel,
  pick,
  pngOf,
  removeButton,
  stripIn,
  tilesIn,
  transfer,
  undoLast,
  waitForPreviews,
  type TestFile,
} from "./image-actions";
import { button, chooseAction, createIdeaNamed, openIdea, watchDialog } from "./page-actions";
import { runWithStack, type Stack } from "./stack";
import { openTab, step } from "./wizard-actions";

const TITLE = "Idėja su vaizdais";
const capture = await createCamera();

const editDescription = async (page: Page, stack: Stack): Promise<void> => {
  await createIdeaNamed(page, TITLE);
  await openIdea(page, TITLE);
  await openTab(page, "Visa idėja");
  const idea = page.getByRole("dialog");
  await button(page, "Redaguoti").waitFor();
  const stopWatching = await watchDialog(page);
  await pick(idea, [await pngOf(stack, "pirmas.png", 800), await pngOf(stack, "trečias.png", 500)]);
  await waitForPreviews(idea, 2);
  const framesGone = await stopWatching();
  check("the first image does not blank the idea", framesGone === 0, `${framesGone} frames`);
  await button(page, "Redaguoti").click();
  const editor = idea.getByRole("textbox", { name: "Aprašymas" });
  await transfer(editor, "paste", [await pngOf(stack, "naujas.png", 700), CORRUPT]);
  await idea.getByText("Failas sugadintas arba tuščias").waitFor();
  await waitForPreviews(idea, 3);
  await page
    .getByRole("button", { name: /Saugoma tik|Išsaugota čia|Sinchron/ })
    .nth(2)
    .waitFor();
  const names = ["pirmas.png", "trečias.png", "naujas.png"];
  await checkNames("an edited description takes images too", idea, [...names, CORRUPT.name]);
  await checkGeometry(page, idea, "description");
  await capture(page, "images-5-description", stripIn(idea));
  await removeButton(idea, CORRUPT.name).click();
  await removeButton(idea, "trečias.png").click();
  await tilesIn(idea).nth(2).waitFor({ state: "detached" });
  await checkNames("a stored image goes alone", idea, ["pirmas.png", "naujas.png"]);
  await undoLast(page);
  await waitForPreviews(idea, 3);
  await checkNames("undo restores a stored image in its place", idea, names);
  await page.reload();
  await openTab(page, "Visa idėja");
  await waitForPreviews(idea, 3);
  await checkNames("a reload keeps the images", idea, names);
};

const useOtherPlaces = async (page: Page, stack: Stack): Promise<void> => {
  const idea = page.getByRole("dialog");
  await openTab(page, "Aptarimas");
  const discussion = page.getByRole("tabpanel", { name: "Aptarimas" });
  await pick(discussion, [await pngOf(stack, "a.png", 710), await pngOf(stack, "b.png", 720)]);
  await waitForPreviews(discussion, 2);
  await removeButton(discussion, "a.png").click();
  await capture(page, "images-6-comment", stripIn(discussion));
  await discussion.getByRole("button", { name: "Siųsti" }).click();
  const sent = discussion.locator("ol > li");
  await waitForPreviews(sent, 1);
  await checkNames("a comment carries the images that were left", sent, ["b.png"]);
  check("the composer is clean again", (await stripIn(discussion).count()) === 1);

  await chooseAction(page, "Įgyvendinimas ir patikra");
  await step(page, "build").waitFor();
  await page.getByLabel("Produkto adresas").fill("example.com");
  await button(page, "Įrašyti nuorodą").click();
  await button(page, "Įrašyti punktą pačiam").click();
  await page.getByLabel("Problema").fill("Neveikia");
  await page.getByRole("button", { name: "Įrašyti", exact: true }).last().click();
  const item = page.locator("[data-item-status]");
  await pick(item, [await pngOf(stack, "ekranas.png", 730)]);
  await waitForPreviews(item, 1);
  await removeButton(item, "ekranas.png").focus();
  await page.keyboard.press("Enter");
  await stripIn(item).waitFor({ state: "detached" });
  const focused = await focusedLabel(page);
  check(
    "a finding keeps the same strip and focus",
    focused === "Pridėti ekrano nuotrauką",
    focused,
  );
  check("the idea stays open", await idea.first().isVisible());
};

const useTouch = async ({ browser, url }: Stack, file: TestFile): Promise<void> => {
  const options = { viewport: PHONE, hasTouch: true, isMobile: true };
  const { page } = await newDevice(browser, "touch", options);
  await page.goto(url);
  await button(page, "Nauja idėja").tap();
  const dialog = page.getByRole("dialog");
  await pick(dialog, [file]);
  await waitForPreviews(dialog, 1);
  await waitForAnimations(page);
  const remove = removeButton(dialog, file.name);
  const { width, height } = (await remove.boundingBox())!;
  const isOnTop = await remove.evaluate((element) => {
    const box = element.getBoundingClientRect();
    const top = document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2);
    return element.contains(top) && getComputedStyle(element).opacity === "1";
  });
  check(
    "the remove button shows without hover",
    isOnTop && width >= 44 && height >= 44,
    `${width}x${height}`,
  );
  await remove.tap();
  await stripIn(dialog).waitFor({ state: "detached" });
  check("one tap removes the image", true);
};

await runWithStack({ name: "stored-images", portOffset: 20, hasRelay: false }, async (stack) => {
  const { page } = await newDevice(stack.browser, "stored-images");
  await page.goto(stack.url);
  await editDescription(page, stack);
  await useOtherPlaces(page, stack);
  await useTouch(stack, await pngOf(stack, "telefonas.png", 740));
});
