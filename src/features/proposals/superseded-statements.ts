import type { Conflict } from "@/db/rows";
import { isSameClaim, sentencesOf } from "@/features/consistency/claim";
import { questionSource } from "@/features/consistency/conflict-source";
import { parseResolution } from "@/features/consistency/resolution";

/** The statements that a resolution replaced. A rejected conflict replaced none. */
const supersededStatements = (conflicts: ReadonlyArray<Conflict>): string[] =>
  conflicts.flatMap((conflict) => {
    const resolution = parseResolution(conflict);
    const sides = [
      { source: conflict.sourceA, statement: conflict.statementA },
      { source: conflict.sourceB, statement: conflict.statementB },
    ];
    const losing = sides.filter(({ source, statement }) => {
      switch (resolution?.kind) {
        case "decision-replaced":
          return source === questionSource(resolution.questionId);
        case "definition-replaced":
          return !isSameClaim(statement, resolution.after);
        case "question-added":
          return resolution.decision === null
            ? resolution.replaced.some(({ questionId }) => source === questionSource(questionId))
            : !isSameClaim(statement, resolution.decision);
        case undefined:
          return false;
      }
    });
    return losing.map(({ statement }) => statement);
  });

/**
 * Leaves out the sentences that a resolution made false, so the model cannot write them again in
 * other words. It changes only what the model reads, and never the stored description.
 */
export const withoutSupersededStatements = (
  description: string,
  conflicts: ReadonlyArray<Conflict>,
  decisions: ReadonlyArray<string>,
): string => {
  const accepted = decisions.flatMap(sentencesOf).map(({ text }) => text);
  const superseded = supersededStatements(conflicts).filter(
    (statement) => !accepted.some((text) => isSameClaim(text, statement)),
  );
  if (superseded.length === 0) return description;
  const kept = sentencesOf(description)
    .filter(({ text }) => superseded.some((statement) => isSameClaim(text, statement)))
    .toReversed()
    .reduce((text, { start, end }) => text.slice(0, start) + text.slice(end), description);
  return kept
    .replace(/^\s*(?:[-*+]|\d+[.)])\s*$/gm, "")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
};
