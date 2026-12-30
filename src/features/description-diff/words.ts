import type { Mark, TextRun } from "./inline-text";

/** A word, or a group of punctuation. Only words are counted for the user. */
export interface Word {
  readonly text: string;
  readonly isCounted: boolean;
  /** The white space in front of it: nothing, a space or a line break. */
  readonly space: string;
  /** More than one piece only when the look changes inside the word. */
  readonly pieces: ReadonlyArray<TextRun>;
}

const WORD_PATTERN =
  /https?:\/\/[^\s<>]*[^\s<>.,;:!?)]|[\p{L}\p{M}\p{N}]+(?:[.,:'’@_-][\p{L}\p{M}\p{N}]+)*|[^\s\p{L}\p{M}\p{N}]/gu;
const COUNTED = /[\p{L}\p{N}]/u;

const sameMarks = (first: ReadonlyArray<Mark>, second: ReadonlyArray<Mark>): boolean =>
  first.join() === second.join();

/** Neighbours with the same look become one run, so a word does not split without a reason. */
export const joinEqualRuns = (runs: ReadonlyArray<TextRun>): TextRun[] =>
  runs.reduce<TextRun[]>((joined, run) => {
    const last = joined.at(-1);
    if (last && sameMarks(last.marks, run.marks))
      joined[joined.length - 1] = { ...last, text: last.text + run.text };
    else if (run.text !== "") joined.push(run);
    return joined;
  }, []);

const simplifySpace = (space: string): string =>
  space.includes("\n") ? "\n" : space === "" ? "" : " ";

interface SplitOptions {
  /** Code keeps its indentation. In other text any white space looks like one space. */
  readonly keepsSpaces?: boolean;
}

export const splitWords = (
  source: ReadonlyArray<TextRun>,
  { keepsSpaces = false }: SplitOptions = {},
): Word[] => {
  const runs = joinEqualRuns(source);
  const starts: number[] = [];
  let length = 0;
  for (const { text } of runs) {
    starts.push(length);
    length += text.length;
  }
  const text = runs.map((run) => run.text).join("");
  let runIndex = 0;
  const piecesBetween = (start: number, end: number): TextRun[] => {
    while (start >= starts[runIndex]! + runs[runIndex]!.text.length) runIndex += 1;
    const pieces: TextRun[] = [];
    for (let index = runIndex; index < runs.length && starts[index]! < end; index += 1) {
      const from = starts[index]!;
      const run = runs[index]!;
      pieces.push({ ...run, text: run.text.slice(Math.max(0, start - from), end - from) });
    }
    return pieces;
  };
  let previousEnd = 0;
  return [...text.matchAll(WORD_PATTERN)].map((match) => {
    const [word] = match;
    const end = match.index + word.length;
    const space = text.slice(previousEnd, match.index);
    const isFirst = previousEnd === 0;
    previousEnd = end;
    return {
      text: word,
      isCounted: COUNTED.test(word),
      space: keepsSpaces ? space : isFirst ? "" : simplifySpace(space),
      pieces: piecesBetween(match.index, end),
    };
  });
};
