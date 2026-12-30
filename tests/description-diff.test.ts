import { describe, expect, test } from "bun:test";
import { isChangedAsWhole, labelsOf, listChanges } from "@/features/description-diff/changes";
import { type DiffBlock, diffDescriptions } from "@/features/description-diff/description-diff";
import { readBlocks } from "@/features/description-diff/blocks";
import { formatSummary, summarizeDiff } from "@/features/description-diff/summary";
import type { DiffWord, WordChange } from "@/features/description-diff/word-diff";
import { collapseWords, groupWords } from "@/features/description-diff/word-groups";
import { spaceBetween, toTextRuns } from "@/features/description-diff/word-text";

const readFixture = (name: string): Promise<string> =>
  Bun.file(new URL(`fixtures/${name}`, import.meta.url)).text();
const [BEFORE, AFTER] = await Promise.all([
  readFixture("description-before.md"),
  readFixture("description-after.md"),
]);

const pick = (words: ReadonlyArray<DiffWord>, change: WordChange): string[] =>
  words.filter((word) => word.change === change).map(({ text }) => text);
const changedWords = (blocks: ReadonlyArray<DiffBlock>, change: WordChange): string[] =>
  blocks.flatMap(({ words }) => pick(words, change));
const labelTexts = (block: DiffBlock): string[] => labelsOf(block).map(({ text }) => text);
const allLabels = (before: string, after: string): string[] =>
  diffDescriptions(before, after).flatMap(labelTexts);
const summaryOf = (before: string, after: string): string =>
  formatSummary(summarizeDiff(diffDescriptions(before, after)));
const longText = (prefix: string, count: number): string =>
  Array.from({ length: count }, (_, index) => `${prefix}${index}`).join(" ");

const wordsOfText = (text: string): string[] =>
  readBlocks(text).flatMap(({ words }) => words.map((word) => word.text));
const isWord = (text: string): boolean => /[\p{L}\p{N}]/u.test(text);
const manyParagraphs = (prefix: string): string =>
  Array.from(
    { length: 80 },
    (_, index) => `${longText(`${prefix}${index}x`, 30)} bendras tekstas ${index}`,
  ).join("\n\n");

describe("words inside a paragraph", () => {
  test("exactly the three changed words are marked", () => {
    const [block] = diffDescriptions(
      "Narys rezervuoja laiką telefonu, moka kortele ir gauna laišką.",
      "Narys rezervuoja vietą telefonu, moka grynaisiais ir gauna žinutę.",
    );
    expect(pick(block!.words, "removed")).toEqual(["laiką", "kortele", "laišką"]);
    expect(pick(block!.words, "added")).toEqual(["vietą", "grynaisiais", "žinutę"]);
  });

  test("punctuation next to a changed word stays unmarked", () => {
    const [block] = diffDescriptions("Kaina yra 9,99 €.", "Kaina yra 12,50 €.");
    expect(pick(block!.words, "added")).toEqual(["12,50"]);
  });

  test("punctuation alone is a change without a word count", () => {
    expect(summaryOf("Ar tai veikia gerai.", "Ar tai veikia gerai?")).toBe(
      "1 pastraipa pakeista, skyryba pakeista 1 vietoje",
    );
  });

  test("the first word keeps a space from the word that it replaces", () => {
    const [block] = diffDescriptions("Senas planas veikia", "Naujas planas veikia");
    const [group] = groupWords(block!.words);
    if (group?.kind !== "change") throw new Error("The first group must be a change");
    expect(spaceBetween(group.removed[0], group.added[0]!)).toBe(" ");
  });

  test("another address behind the same link text is a change", () => {
    const [block] = diffDescriptions("Žr. [čia](https://a.lt)", "Žr. [čia](https://b.lt)");
    expect(pick(block!.words, "added")).toEqual(["https://b.lt"]);
  });

  test("unrelated paragraphs do not mix their words", () => {
    const blocks = diffDescriptions("Mokėti galima kortele.", "Pranešimai ateina kasdien ryte.");
    expect(blocks.map(({ kind }) => kind)).toEqual(["removed", "added"]);
  });
});

describe("formatting and moves", () => {
  test.each([
    ["a heading level", "## Kaina", "### Kaina", "2 lygio antraštė → 3 lygio antraštė"],
    ["bold", "Kaina yra maža", "Kaina yra **maža**", "pusjuodis šriftas"],
    ["bold inside a word", "**Kai**na maža", "**Kaina** maža", "pusjuodis šriftas"],
    ["bold that becomes italic", "**Kaina**", "*Kaina*", "pusjuodis šriftas, kursyvas"],
    ["a list marker", "- Kaina", "1. Kaina", "sąrašo punktas → numeruotas punktas"],
    ["a list instead of a paragraph", "Kaina", "- Kaina", "paprasta pastraipa → sąrašo punktas"],
    ["a finished task", "- [ ] Kaina", "- [x] Kaina", "neatlikta užduotis → atlikta užduotis"],
    ["alignment", "Kaina", '<p align="center">Kaina</p>', "lygiuotė"],
    ["a line break", "Kaina yra\nmaža", "Kaina yra maža", "tarpai ir eilutės"],
    ["code indentation", "```\n a\n```", "```\n  a\n```", "tarpai ir eilutės"],
  ])("%s is formatting, not a word change", (_, before, after, name) => {
    expect(allLabels(before, after)).toEqual([`Formatavimas: ${name}`]);
    expect(summaryOf(before, after)).toBe("formatavimas pakeistas 1 vietoje");
  });

  test("a moved paragraph is moved, not removed and added", () => {
    const blocks = diffDescriptions(
      "Pirma dalis.\n\nAntra.\n\nTrečia.",
      "Antra.\n\nTrečia.\n\nPirma dalis.",
    );
    expect(blocks.map(labelTexts)).toEqual([[], [], ["Perkelta"]]);
  });

  test("a moved paragraph with a new word shows both", () => {
    const [first, second, third] = ["Narys gali rezervuoti laiką", "Kaina", "Kalba"];
    const blocks = diffDescriptions(
      [first, second, third].join("\n\n"),
      [second, third, `${first} telefonu`].join("\n\n"),
    );
    expect(labelTexts(blocks.at(-1)!)).toEqual(["Perkelta", "Pakeista"]);
    expect(changedWords(blocks, "added")).toEqual(["telefonu"]);
  });

  test("a new first item does not change the numbered items after it", () => {
    const blocks = diffDescriptions("1. Kaina\n2. Kalba", "1. Laikas\n2. Kaina\n3. Kalba");
    expect(blocks.map(({ kind }) => kind)).toEqual(["added", "same", "same"]);
    expect(blocks.map(({ marker }) => marker)).toEqual(["1.", "2.", "3."]);
  });

  test("an added line is a paragraph without words or punctuation", () => {
    expect(summaryOf("Kaina", "Kaina\n\n---")).toBe("1 pastraipa pridėta");
  });
});

describe("collapsed text", () => {
  const before = `${longText("a", 40)} senas ${longText("b", 40)} trinamas ${longText("c", 40)}`;
  const after = `${longText("a", 40)} naujas ${longText("b", 40)} ${longText("c", 40)}`;
  const [block] = diffDescriptions(before, after);
  const groups = collapseWords(block!.words);

  test("no changed word is hidden", () => {
    const hidden = groups.flatMap((group) => (group.kind === "hidden" ? group.words : []));
    expect(hidden.length).toBeGreaterThan(80);
    expect(hidden.every(({ change, oldLook }) => change === "same" && !oldLook)).toBe(true);
    expect(groups.filter(({ kind }) => kind === "change")).toHaveLength(2);
  });

  test("a few words stay around each change", () => {
    expect(groups.map(({ kind }) => kind)).toEqual([
      "hidden",
      "same",
      "change",
      "same",
      "hidden",
      "same",
      "change",
      "same",
      "hidden",
    ]);
  });

  test("the expanded text is the whole new paragraph", () => {
    const rest = block!.words.filter(({ change }) => change !== "removed");
    expect(
      toTextRuns(rest)
        .map(({ text }) => text)
        .join(""),
    ).toBe(after);
  });

  test("a word with new formatting stays visible", () => {
    const text = longText("a", 60);
    const [bold] = diffDescriptions(text, text.replace("a30", "**a30**"));
    const shown = collapseWords(bold!.words).flatMap((group) =>
      group.kind === "same" ? group.words : [],
    );
    expect(shown.some(({ text: word }) => word === "a30")).toBe(true);
  });

  test("a short paragraph hides nothing", () => {
    const [short] = diffDescriptions("Kaina yra maža visiems", "Kaina yra didelė visiems");
    expect(collapseWords(short!.words).some(({ kind }) => kind === "hidden")).toBe(false);
  });
});

describe("the whole description", () => {
  const blocks = diffDescriptions(BEFORE, AFTER);

  test("the diff holds every word of both texts", () => {
    const words = blocks.flatMap((block) => block.words);
    const kept = (gone: WordChange): string[] =>
      words.filter(({ change }) => change !== gone).map(({ text }) => text);
    expect(kept("removed")).toEqual(wordsOfText(AFTER));
    expect(kept("added").toSorted()).toEqual(wordsOfText(BEFORE).toSorted());
  });

  test("each kind of change has its label", () => {
    expect(blocks.map(labelTexts).filter((labels) => labels.length > 0)).toEqual([
      ["Pakeista"],
      ["Perkelta"],
      ["Formatavimas: 2 lygio antraštė → 3 lygio antraštė"],
      ["Formatavimas: pusjuodis šriftas"],
      ["Pakeista"],
      ["Pakeista"],
      ["Pašalinta"],
      ["Pridėta"],
    ]);
  });

  test("the summary counts what is marked", () => {
    const counts = summarizeDiff(blocks);
    expect(counts.addedWords).toBe(changedWords(blocks, "added").filter(isWord).length);
    expect(counts.removedWords).toBe(changedWords(blocks, "removed").filter(isWord).length);
    expect(formatSummary(counts)).toBe(
      "3 pastraipos pakeistos, 1 pastraipa pridėta, 1 pastraipa pašalinta, 1 pastraipa perkelta, 11 žodžių pridėta, 10 pašalinta, formatavimas pakeistas 2 vietose",
    );
  });

  test("the buttons visit each marked place once", () => {
    const whole = blocks.filter(isChangedAsWhole);
    const parts = blocks
      .flatMap(({ words }) => groupWords(words))
      .filter(({ kind }) => kind === "change");
    expect(listChanges(blocks)).toHaveLength(whole.length + parts.length);
    expect(listChanges(blocks)[0]).toBe("pašalinta „telefonu“, pridėta „programėlėje“");
  });

  test("equal texts and other blank lines are no change", () => {
    expect(listChanges(diffDescriptions(BEFORE, BEFORE))).toEqual([]);
    expect(listChanges(diffDescriptions("a\n\nb", "a\n\n\n\nb\n"))).toEqual([]);
    expect(diffDescriptions("", "")).toEqual([]);
  });

  test("an empty old description shows everything as added", () => {
    expect(diffDescriptions("", "Kaina\n\nKalba").map(({ kind }) => kind)).toEqual([
      "added",
      "added",
    ]);
  });
});

test("the summary uses the words of the specification", () => {
  const none = { added: 0, removed: 0, moved: 0, formatted: 0, punctuation: 0 };
  expect(formatSummary({ ...none, changed: 3, addedWords: 12, removedWords: 8 })).toBe(
    "3 pastraipos pakeistos, 12 žodžių pridėta, 8 pašalinta",
  );
});

test("a very long rewritten description is compared quickly", () => {
  const start = performance.now();
  diffDescriptions(manyParagraphs("a"), manyParagraphs("b"));
  expect(performance.now() - start).toBeLessThan(1000);
});
