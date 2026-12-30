import { type Forms, plural } from "@/lib/plural";
import type { DiffBlock } from "./description-diff";
import { groupWords } from "./word-groups";

export interface DiffSummary {
  readonly changed: number;
  readonly added: number;
  readonly removed: number;
  readonly moved: number;
  readonly formatted: number;
  readonly addedWords: number;
  readonly removedWords: number;
  /** Changes of punctuation alone. They have no word to count. */
  readonly punctuation: number;
}

export const summarizeDiff = (blocks: ReadonlyArray<DiffBlock>): DiffSummary => {
  const countBlocks = (isWanted: (block: DiffBlock) => boolean): number =>
    blocks.filter(isWanted).length;
  const words = blocks.flatMap((block) => block.words).filter(({ isCounted }) => isCounted);
  const punctuationGroups = blocks
    .filter(({ kind }) => kind === "changed")
    .flatMap((block) => groupWords(block.words))
    .filter(
      (group) =>
        group.kind === "change" &&
        [...group.removed, ...group.added].every(({ isCounted }) => !isCounted),
    );
  return {
    changed: countBlocks(({ kind }) => kind === "changed"),
    added: countBlocks(({ kind }) => kind === "added"),
    removed: countBlocks(({ kind }) => kind === "removed"),
    moved: countBlocks(({ isMoved }) => isMoved),
    formatted: countBlocks(({ formatting }) => formatting.length > 0),
    addedWords: words.filter(({ change }) => change === "added").length,
    removedWords: words.filter(({ change }) => change === "removed").length,
    punctuation: punctuationGroups.length,
  };
};

const paragraphs = (one: string, few: string): Forms => ({
  one: `pastraipa ${one}`,
  few: `pastraipos ${few}`,
  other: `pastraipų ${one}`,
});
const PLACES: Forms = { one: "vietoje", few: "vietose", other: "vietų" };
const ADDED_WORDS: Forms = {
  one: "žodis pridėtas",
  few: "žodžiai pridėta",
  other: "žodžių pridėta",
};
const REMOVED_WORDS: Forms = {
  one: "žodis pašalintas",
  few: "žodžiai pašalinta",
  other: "žodžių pašalinta",
};
/** After the added words the noun is already said. */
const REMOVED_SHORT: Forms = { one: "pašalintas", few: "pašalinta", other: "pašalinta" };

const counted = (count: number, forms: Forms): string[] =>
  count > 0 ? [plural(count, forms)] : [];

/** For example "3 pastraipos pakeistos, 12 žodžių pridėta, 8 pašalinta". Empty without a change. */
export const formatSummary = (summary: DiffSummary): string =>
  [
    ...counted(summary.changed, paragraphs("pakeista", "pakeistos")),
    ...counted(summary.added, paragraphs("pridėta", "pridėtos")),
    ...counted(summary.removed, paragraphs("pašalinta", "pašalintos")),
    ...counted(summary.moved, paragraphs("perkelta", "perkeltos")),
    ...counted(summary.addedWords, ADDED_WORDS),
    ...counted(summary.removedWords, summary.addedWords > 0 ? REMOVED_SHORT : REMOVED_WORDS),
    ...counted(summary.punctuation, PLACES).map((places) => `skyryba pakeista ${places}`),
    ...counted(summary.formatted, PLACES).map((places) => `formatavimas pakeistas ${places}`),
  ].join(", ");
