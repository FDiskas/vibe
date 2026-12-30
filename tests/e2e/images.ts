/** Proves that each image of a new idea has a preview and can be removed alone. */
import type { Page } from "playwright";
import { check, createCamera, newDevice } from "./harness";
import {
  checkGeometry,
  checkNames,
  CORRUPT,
  DOCUMENT,
  focusedLabel,
  pick,
  pngOf,
  removeButton,
  stripIn,
  tilesIn,
  transfer,
  undoLast,
  waitForDuplicateNote,
  waitForPreviews,
} from "./image-actions";
import { button, openIdea, renameIdea } from "./page-actions";
import { runWithStack, type Stack } from "./stack";
import { openTab, step } from "./wizard-actions";

const TITLE = "Idėja su vaizdais";
const LONG_NAME = "Jūros pakrantės eskizas su labai ilgu failo pavadinimu 2026.png";
const FIELD = "Aprašyk mintį savais žodžiais";
const capture = await createCamera();

/** The app opens the new idea by itself, and its images stand in the whole idea. */
const startWith = async (page: Page, title: string): Promise<void> => {
  await page.getByLabel(FIELD).fill(title);
  await button(page, "Pradėti").click();
  await step(page).waitFor();
  await renameIdea(page, title);
  await openTab(page, "Visa idėja");
};

const createWithThree = async (page: Page, stack: Stack): Promise<void> => {
  await button(page, "Nauja idėja").click();
  const dialog = page.getByRole("dialog", { name: "Nauja idėja" });
  await capture(page, "images-1-empty");
  const files = [
    await pngOf(stack, "pirmas.png", 800),
    await pngOf(stack, LONG_NAME, 900),
    await pngOf(stack, "trečias.png", 500, 900),
  ];
  const uploads: string[] = [];
  page.on("request", (request) => {
    if (request.method() !== "GET") uploads.push(request.url());
  });
  await pick(dialog, files);
  await waitForPreviews(dialog, 3);
  await checkNames(
    "three images give three thumbnails",
    dialog,
    files.map(({ name }) => name),
  );
  const texts = await tilesIn(dialog).allInnerTexts();
  check(
    "each thumbnail tells its size",
    texts.every((text) => /\d (KB|B|MB)/.test(text)),
    texts,
  );
  const alts = await tilesIn(dialog)
    .locator("img")
    .evaluateAll((images) => images.map((image) => image.getAttribute("alt")));
  check("the alt text is the file name", alts.join() === files.map(({ name }) => name).join());
  await capture(page, "images-2-three");
  await checkGeometry(page, dialog, "three");

  await removeButton(dialog, LONG_NAME).click();
  await checkNames("removing the middle one keeps the others", dialog, [
    "pirmas.png",
    "trečias.png",
  ]);
  await undoLast(page);
  await waitForPreviews(dialog, 3);
  await checkNames(
    "undo restores it in its place",
    dialog,
    files.map(({ name }) => name),
  );

  await button(page, `Atidaryti „pirmas.png“`).click();
  const lightbox = page.getByRole("dialog", { name: "pirmas.png" });
  const width = await lightbox
    .getByRole("img")
    .evaluate((image: HTMLImageElement) => image.decode().then(() => image.naturalWidth));
  check("the lightbox shows the full image before it is stored", width === 800, `${width}px`);
  await capture(page, "images-4-lightbox");
  await page.keyboard.press("Delete");
  await page.keyboard.press("Escape");
  await lightbox.waitFor({ state: "detached" });
  check("closing the lightbox changes nothing", (await tilesIn(dialog).count()) === 3);
  check("previews upload nothing", uploads.length === 0, uploads.join());

  await removeButton(dialog, LONG_NAME).click();
  await startWith(page, TITLE);
  await page.getByText("Vaizdas pašalintas").waitFor({ state: "detached" });
  check("no undo stays that would change the next idea", true);
  const idea = page.getByRole("dialog");
  await waitForPreviews(idea, 2);
  await checkNames("the idea has the two images that were left", idea, [
    "pirmas.png",
    "trečias.png",
  ]);
};

const checkEveryWayIn = async (page: Page, stack: Stack): Promise<void> => {
  const dialog = page.getByRole("dialog", { name: "Nauja idėja" });
  const editor = dialog.getByLabel(FIELD);
  const [picked, pasted, dropped, copied] = await Promise.all([
    pngOf(stack, "pasirinktas.png", 640),
    pngOf(stack, "įklijuotas.png", 650),
    pngOf(stack, "numestas.png", 660),
    pngOf(stack, "image.png", 670),
  ]);
  await page.goto(stack.url);
  await button(page, "Nauja idėja").click();
  check("a new idea starts with no images", (await stripIn(dialog).count()) === 0);
  await pick(dialog, [picked!]);
  await transfer(editor, "paste", [pasted!]);
  await transfer(editor, "drop", [dropped!]);
  await transfer(
    editor,
    "paste",
    [copied!],
    '<meta charset="utf-8"><img src="https://x.test/a.png">',
  );
  await waitForPreviews(dialog, 4);
  const names = [picked!.name, pasted!.name, dropped!.name, copied!.name];
  await checkNames("button, paste and drop fill one strip", dialog, names);

  await transfer(editor, "paste", [picked!], "<p>Tekstas</p>");
  check("a picture beside pasted text is left out", (await tilesIn(dialog).count()) === 4);

  await transfer(editor, "drop", [{ ...pasted!, name: "kopija.png" }]);
  await waitForDuplicateNote(page, "kopija.png");
  await checkNames("an equal image is reported and not added", dialog, names);

  await transfer(editor, "drop", [CORRUPT, DOCUMENT]);
  await dialog.getByText("Failas sugadintas arba tuščias").waitFor();
  await dialog.getByText("Tai ne vaizdo failas").waitFor();
  check("bad files show their reasons", (await tilesIn(dialog).count()) === 6);
  await removeButton(dialog, DOCUMENT.name).click();
  await capture(page, "images-3-error", stripIn(dialog));
  await checkGeometry(page, dialog, "error");
  await removeButton(dialog, CORRUPT.name).click();
  await checkNames("removing an error leaves the images", dialog, names);
};

const useKeyboard = async (page: Page): Promise<void> => {
  const dialog = page.getByRole("dialog", { name: "Nauja idėja" });
  await button(page, "Atidaryti „pasirinktas.png“").focus();
  await page.keyboard.press("Tab");
  const second = await focusedLabel(page);
  check("Tab reaches the remove button", second === "Pašalinti „pasirinktas.png“", second);
  await page.keyboard.press("Enter");
  const next = await focusedLabel(page);
  check("the next image takes the focus", next === "Atidaryti „įklijuotas.png“", next);
  await button(page, "Atidaryti „image.png“").focus();
  await page.keyboard.press("Delete");
  const previous = await focusedLabel(page);
  check(
    "after the last one the image before it",
    previous === "Atidaryti „numestas.png“",
    previous,
  );

  await page.keyboard.press("Enter");
  const lightbox = page.getByRole("dialog", { name: "numestas.png" });
  await lightbox.getByRole("button", { name: "Pašalinti" }).click();
  await lightbox.waitFor({ state: "detached" });
  await page.waitForTimeout(100);
  const afterLightbox = await focusedLabel(page);
  check(
    "the lightbox also passes the focus on",
    afterLightbox === "Atidaryti „įklijuotas.png“",
    afterLightbox,
  );
  await page.keyboard.press("Delete");
  const attach = await focusedLabel(page);
  check("after the only one the attach button", attach === "Pridėti vaizdą", attach);
  check("no images, no strip", (await stripIn(dialog).count()) === 0);
};

const reduceLarge = async (page: Page, stack: Stack): Promise<void> => {
  const dialog = page.getByRole("dialog", { name: "Nauja idėja" });
  const large = await pngOf(stack, "didelis.png", 3000, 1500);
  await pick(dialog, [large]);
  await page.getByText("Didelis failas").waitFor();
  await button(page, /Sumažinti iki/).click();
  await waitForPreviews(dialog, 1);
  const text = await tilesIn(dialog).first().innerText();
  check("a reduced image tells both sizes", /B \(buvo [\d,]+ (KB|MB)\)/.test(text), text);
  await pick(dialog, [large]);
  await waitForDuplicateNote(page, large.name);
  check(
    "the original of a reduced image counts as the same image",
    (await tilesIn(dialog).count()) === 1,
  );
  await startWith(page, "Didelis vaizdas");
  await page.goto(stack.url);
  await openIdea(page, "Didelis vaizdas");
  await openTab(page, "Visa idėja");
  const idea = page.getByRole("dialog");
  await waitForPreviews(idea, 1);
  const stored = await tilesIn(idea).first().innerText();
  check("the stored image still tells both sizes", stored.includes("(buvo "), stored);
  await pick(idea, [large]);
  await waitForDuplicateNote(page, large.name);
  check("a stored image is found by its original", (await tilesIn(idea).count()) === 1);
};

await runWithStack({ name: "images", portOffset: 19, hasRelay: false }, async (stack) => {
  const { page } = await newDevice(stack.browser, "images");
  await page.goto(stack.url);
  await createWithThree(page, stack);
  await checkEveryWayIn(page, stack);
  await useKeyboard(page);
  await reduceLarge(page, stack);
});
