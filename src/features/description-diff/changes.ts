import type { DiffBlock } from "./description-diff";
import type { DiffWord } from "./word-diff";
import { type ChangeGroup, groupWords } from "./word-groups";

export interface BlockLabel {
  readonly kind: "moved" | "added" | "removed" | "changed" | "formatting";
  readonly text: string;
}

const KIND_LABELS: Readonly<Record<DiffBlock["kind"], ReadonlyArray<BlockLabel>>> = {
  same: [],
  added: [{ kind: "added", text: "Pridėta" }],
  removed: [{ kind: "removed", text: "Pašalinta" }],
  changed: [{ kind: "changed", text: "Pakeista" }],
};

/** What the user must know about a block besides its words. */
export const labelsOf = ({ kind, isMoved, formatting }: DiffBlock): BlockLabel[] => [
  ...(isMoved ? [{ kind: "moved", text: "Perkelta" } as const] : []),
  ...KIND_LABELS[kind],
  ...(formatting.length > 0
    ? [{ kind: "formatting", text: `Formatavimas: ${formatting.join(", ")}` } as const]
    : []),
];

/** A block whose words stayed is one change as a whole: it moved, or it only looks different. */
export const isChangedAsWhole = ({ kind, isMoved, formatting }: DiffBlock): boolean =>
  kind === "same" && (isMoved || formatting.length > 0);

export const wordsToText = (words: ReadonlyArray<DiffWord>): string =>
  words
    .map(({ text, space }) => `${space}${text}`)
    .join("")
    .trim();

const describeGroup = ({ removed, added }: ChangeGroup): string =>
  [
    ...(removed.length > 0 ? [`pašalinta „${wordsToText(removed)}“`] : []),
    ...(added.length > 0 ? [`pridėta „${wordsToText(added)}“`] : []),
  ].join(", ");

/** Every place that the next and previous buttons visit, in the order of the page. */
export const listChanges = (blocks: ReadonlyArray<DiffBlock>): string[] =>
  blocks.flatMap((block) =>
    isChangedAsWhole(block)
      ? [
          `${labelsOf(block)
            .map(({ text }) => text)
            .join(". ")}. „${wordsToText(block.words)}“`,
        ]
      : groupWords(block.words).flatMap((group) =>
          group.kind === "change" ? [describeGroup(group)] : [],
        ),
  );
