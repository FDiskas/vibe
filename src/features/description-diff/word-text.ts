import type { TextRun } from "./inline-text";
import type { DiffWord } from "./word-diff";
import { joinEqualRuns } from "./words";

/** An old and a new word can stand side by side only in the diff, so they need a space of their own. */
export const spaceBetween = (previous: DiffWord | undefined, next: DiffWord): string =>
  next.space || (previous?.isCounted && next.isCounted ? " " : "");

/** The words as few runs of text, without the white space in front of the first one. */
export const toTextRuns = (words: ReadonlyArray<DiffWord>): TextRun[] =>
  joinEqualRuns(
    words.flatMap((word, index) => {
      const previous = words[index - 1];
      if (!previous) return word.pieces;
      const [before, after] = [previous.pieces.at(-1)?.marks, word.pieces[0]?.marks];
      const isSameLook = before && after && before.join() === after.join();
      return [
        { text: spaceBetween(previous, word), marks: isSameLook ? before : [] },
        ...word.pieces,
      ];
    }),
  );
