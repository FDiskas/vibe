import type { Pair } from "./align";
import { type BlockFormat, describeFormatChange } from "./block-format";
import { type Block, readBlocks } from "./blocks";
import type { Mark } from "./inline-text";
import { matchBlocks } from "./match-blocks";
import { addWords, diffWords, type DiffWord, removeWords } from "./word-diff";

export interface DiffBlock {
  readonly kind: "same" | "changed" | "added" | "removed";
  readonly isMoved: boolean;
  /** Names of the formatting changes. Empty when only words changed. */
  readonly formatting: ReadonlyArray<string>;
  readonly format: BlockFormat;
  readonly marker: string;
  readonly words: ReadonlyArray<DiffWord>;
}

const MARK_NAMES: Readonly<Record<Mark, string>> = {
  bold: "pusjuodis šriftas",
  italic: "kursyvas",
  strike: "perbraukimas",
  code: "kodo šriftas",
  link: "nuoroda",
};
const SPACE_NAME = "tarpai ir eilutės";

const marksOf = (pieces: DiffWord["pieces"], mark: Mark): string =>
  pieces.map(({ text, marks }) => `${text.length}${marks.includes(mark)}`).join();

const hasMark = (pieces: DiffWord["pieces"], mark: Mark): boolean =>
  pieces.some(({ marks }) => marks.includes(mark));

const hasMarkChange = ({ pieces, oldLook }: DiffWord, mark: Mark): boolean => {
  if (!oldLook) return false;
  if (!hasMark(pieces, mark) && !hasMark(oldLook.pieces, mark)) return false;
  return marksOf(pieces, mark) !== marksOf(oldLook.pieces, mark);
};

const describeLookChange = (words: ReadonlyArray<DiffWord>): string[] => {
  const names = (Object.keys(MARK_NAMES) as Mark[])
    .filter((mark) => words.some((word) => hasMarkChange(word, mark)))
    .map((mark) => MARK_NAMES[mark]);
  const hasNewSpace = words.some(({ space, oldLook }) => oldLook && oldLook.space !== space);
  return hasNewSpace && names.length === 0 ? [SPACE_NAME] : names;
};

const comparePair = (before: Block, after: Block): Omit<DiffBlock, "isMoved"> => {
  const words = diffWords(before.words, after.words);
  return {
    kind: words.some(({ change }) => change !== "same") ? "changed" : "same",
    formatting: [
      ...describeFormatChange(before.format, after.format),
      ...describeLookChange(words),
    ],
    format: after.format,
    marker: after.marker,
    words,
  };
};

const removedBlock = ({ format, marker, words }: Block): DiffBlock => ({
  kind: "removed",
  isMoved: false,
  formatting: [],
  format,
  marker,
  words: removeWords(words),
});

const addedBlock = ({ format, marker, words }: Block): DiffBlock => ({
  kind: "added",
  isMoved: false,
  formatting: [],
  format,
  marker,
  words: addWords(words),
});

/** Follows the order of the new text. A removed block stands where it was between its neighbours. */
export const diffDescriptions = (beforeText: string, afterText: string): DiffBlock[] => {
  const before = readBlocks(beforeText);
  const after = readBlocks(afterText);
  const { kept, moved } = matchBlocks(before, after);
  const movedSources = new Set(moved.values());

  const blocksUntil = (
    [startBefore, startAfter]: Pair,
    [endBefore, endAfter]: Pair,
  ): DiffBlock[] => [
    ...before
      .slice(startBefore, endBefore)
      .filter((_, offset) => !movedSources.has(startBefore + offset))
      .map(removedBlock),
    ...after.slice(startAfter, endAfter).map((block, offset) => {
      const source = moved.get(startAfter + offset);
      return source === undefined
        ? addedBlock(block)
        : { ...comparePair(before[source]!, block), isMoved: true };
    }),
  ];

  const result: DiffBlock[] = [];
  let start: Pair = [0, 0];
  for (const [i, j] of kept) {
    result.push(...blocksUntil(start, [i, j]), {
      ...comparePair(before[i]!, after[j]!),
      isMoved: false,
    });
    start = [i + 1, j + 1];
  }
  return [...result, ...blocksUntil(start, [before.length, after.length])];
};
