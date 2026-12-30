import type { DiffWord } from "./word-diff";

/** A stretch of a block that is drawn in one way. */
export type WordGroup =
  | { readonly kind: "same"; readonly words: ReadonlyArray<DiffWord> }
  | { readonly kind: "hidden"; readonly words: ReadonlyArray<DiffWord> }
  | {
      readonly kind: "change";
      readonly removed: ReadonlyArray<DiffWord>;
      readonly added: ReadonlyArray<DiffWord>;
    };

export type ChangeGroup = Extract<WordGroup, { kind: "change" }>;

const CONTEXT_WORDS = 6;
/** Hiding fewer words would save less room than the mark in their place takes. */
const MIN_HIDDEN_WORDS = 8;

const isChanged = ({ change, oldLook }: DiffWord): boolean => change !== "same" || oldLook !== null;

/** A block without a changed word shows its start, so the user still knows which one it is. */
const visibleFlags = (words: ReadonlyArray<DiffWord>): boolean[] => {
  const anchors = words.flatMap((word, index) => (isChanged(word) ? [index] : []));
  const flags = words.map((_, index) => anchors.length === 0 && index < 2 * CONTEXT_WORDS);
  for (const anchor of anchors)
    flags.fill(true, Math.max(0, anchor - CONTEXT_WORDS), anchor + CONTEXT_WORDS + 1);
  return flags;
};

const stretchesOf = <Item, Key>(
  items: ReadonlyArray<Item>,
  keyOf: (item: Item, index: number) => Key,
): Array<{ key: Key; items: Item[] }> =>
  items.reduce<Array<{ key: Key; items: Item[] }>>((stretches, item, index) => {
    const key = keyOf(item, index);
    const last = stretches.at(-1);
    if (last?.key === key) last.items.push(item);
    else stretches.push({ key, items: [item] });
    return stretches;
  }, []);

export const groupWords = (words: ReadonlyArray<DiffWord>): WordGroup[] =>
  stretchesOf(words, ({ change }) => change === "same").map(({ key, items }) =>
    key
      ? { kind: "same", words: items }
      : {
          kind: "change",
          removed: items.filter(({ change }) => change === "removed"),
          added: items.filter(({ change }) => change === "added"),
        },
  );

/** Hides long stretches that did not change. Every changed word stays, with a few words around it. */
export const collapseWords = (words: ReadonlyArray<DiffWord>): WordGroup[] => {
  const flags = visibleFlags(words);
  const stretches = stretchesOf(words, (_, index) => flags[index]!).map(({ key, items }) => ({
    isShown: key || items.length < MIN_HIDDEN_WORDS,
    items,
  }));
  return stretchesOf(stretches, ({ isShown }) => isShown).flatMap(({ key, items }) => {
    const joined = items.flatMap((stretch) => stretch.items);
    return key ? groupWords(joined) : [{ kind: "hidden" as const, words: joined }];
  });
};

export const canCollapse = (words: ReadonlyArray<DiffWord>): boolean =>
  collapseWords(words).some(({ kind }) => kind === "hidden");
