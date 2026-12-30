import type { Idea } from "@/db/rows";
import type { IdeaFacts } from "./idea-facts";

type ImpactFacts = Pick<IdeaFacts, "description" | "analysis" | "isExported">;

/** The later steps that a changed decision makes stale, in plain words. */
export const staleAfterChange = (
  { exportedAt }: Pick<Idea, "exportedAt">,
  { description, analysis, isExported }: ImpactFacts,
): string[] => [
  ...(description === "confirmed" || description === "outdated" ? ["aprašymas"] : []),
  ...(analysis === "reviewed" || analysis === "unreviewed" ? ["analizė"] : []),
  ...(exportedAt !== null || isExported ? ["eksportas"] : []),
];

export const describeImpact = (stale: ReadonlyArray<string>): string =>
  stale.length === 0
    ? "Vėlesni žingsniai nepasikeis."
    : `Pakeitus pasens: ${stale.join(", ")}. Pakeitimą galėsite atšaukti.`;
