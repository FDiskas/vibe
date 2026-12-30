import { align } from "./align";
import type { TextRun } from "./inline-text";
import type { Word } from "./words";

export type WordChange = "same" | "removed" | "added";

export interface DiffWord extends Word {
  readonly change: WordChange;
  /** The old look of a word that stayed. Null when the look did not change. */
  readonly oldLook: Pick<Word, "space" | "pieces"> | null;
}

const markWords = (words: ReadonlyArray<Word>, change: WordChange): DiffWord[] =>
  words.map((word) => ({ ...word, change, oldLook: null }));

export const removeWords = (words: ReadonlyArray<Word>): DiffWord[] => markWords(words, "removed");
export const addWords = (words: ReadonlyArray<Word>): DiffWord[] => markWords(words, "added");

const lookOf = (pieces: ReadonlyArray<TextRun>): string =>
  pieces.map(({ text, marks }) => `${text.length}${marks.join()}`).join(" ");

/** The removed words of each place come before the added ones. */
export const diffWords = (before: ReadonlyArray<Word>, after: ReadonlyArray<Word>): DiffWord[] => {
  const pairs = align({ before: before.length, after: after.length }, (i, j) =>
    before[i]!.text === after[j]!.text ? 1 : 0,
  );
  const result: DiffWord[] = [];
  let [nextBefore, nextAfter] = [0, 0];
  for (const [i, j] of pairs) {
    const [oldWord, newWord] = [before[i]!, after[j]!];
    // A changed neighbour moves the white space, so only the space between two kept words counts.
    const followsKeptText = i === nextBefore && j === nextAfter;
    const hasNewLook =
      lookOf(oldWord.pieces) !== lookOf(newWord.pieces) ||
      (followsKeptText && oldWord.space !== newWord.space);
    result.push(
      ...removeWords(before.slice(nextBefore, i)),
      ...addWords(after.slice(nextAfter, j)),
      { ...newWord, change: "same", oldLook: hasNewLook ? oldWord : null },
    );
    [nextBefore, nextAfter] = [i + 1, j + 1];
  }
  return [...result, ...removeWords(before.slice(nextBefore)), ...addWords(after.slice(nextAfter))];
};
