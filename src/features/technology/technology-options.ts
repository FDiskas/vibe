import { z } from "zod";
import type { TechnologyItem } from "@/db/rows";
import type { StoredOptions } from "@/features/questions/question-options";

const alternativesSchema = z.array(z.object({ name: z.string(), tradeOff: z.string() }));
export type Alternative = z.infer<typeof alternativesSchema>[number];

type ItemText = Pick<
  TechnologyItem,
  "choice" | "reason" | "alternativesMarkdown" | "alternativesJson"
>;

const LIST_MARK = /^\s*[-*+]\s+/;

const parseAlternatives = (json: string | null): Alternative[] | null => {
  if (!json) return null;
  try {
    return alternativesSchema.safeParse(JSON.parse(json)).data ?? null;
  } catch {
    return null;
  }
};

/** Older items only name their alternatives, as the lines of a list. */
export const alternativesOf = ({
  alternativesJson,
  alternativesMarkdown,
}: Pick<ItemText, "alternativesJson" | "alternativesMarkdown">): Alternative[] =>
  parseAlternatives(alternativesJson) ??
  alternativesMarkdown
    .split("\n")
    .map((line) => ({ name: line.replace(LIST_MARK, "").trim(), tradeOff: "" }))
    .filter(({ name }) => name !== "");

/** The decision keeps its choices, so a later change shows the same cards again. */
export const technologyOptions = (item: ItemText): StoredOptions => ({
  options: [
    { label: item.choice, tradeOff: item.reason, decision: item.choice },
    ...alternativesOf(item).map(({ name, tradeOff }) => ({
      label: name,
      tradeOff,
      decision: name,
    })),
  ],
  recommended: item.choice,
  why: null,
});

/** What the user chose for one recommended item. */
export interface TechnologySelection {
  readonly item: TechnologyItem;
  readonly choice: string;
  readonly reason: string;
  /** True when the user wrote the choice. */
  readonly isOwnWords: boolean;
}
