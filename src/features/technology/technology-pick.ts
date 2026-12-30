import type { TechnologyItem } from "@/db/rows";
import { alternativesOf, type TechnologySelection } from "./technology-options";

export const RECOMMENDED = "recommended";
export const NOT_NEEDED = "not-needed";
export const OWN_CHOICE = "own-choice";

export interface TechnologyPick {
  readonly id: string;
  /** What the user wrote for the choice "Kitaip". */
  readonly text: string;
}

export const FIRST_PICK: TechnologyPick = { id: RECOMMENDED, text: "" };

/** Null when the user does not want this part at all. */
export const selectionOf = (
  item: TechnologyItem,
  { id, text }: TechnologyPick,
): TechnologySelection | null => {
  if (id === NOT_NEEDED) return null;
  if (id === OWN_CHOICE)
    return { item, choice: text.trim(), reason: "Pasirinkta savarankiškai", isOwnWords: true };
  const alternative = alternativesOf(item).find(({ name }) => name === id);
  return alternative
    ? {
        item,
        choice: alternative.name,
        reason: alternative.tradeOff || `Pasirinkta vietoj „${item.choice}“`,
        isOwnWords: false,
      }
    : { item, choice: item.choice, reason: item.reason, isOwnWords: false };
};
