import { z } from "zod";
import { LENGTHS } from "@/features/ai/answer-lengths";
import type { ConsistencyContext } from "./consistency-context";
import type { Conflict } from "@/db/rows";
import type { CleanAnswer } from "@/features/ai/run-ai-task";
import { isSelfConflict, normalizeQuote, type FoundConflict } from "./conflict-identity";

const instructions =
  "Find real contradictions only. Copy the two conflicting quotes. They must be different texts. Use the exact source codes without brackets or translation. Repeat a code only for conflicting quotes within one source. Do not report the pairs that are already reviewed. Prioritize changed labels. In affectedLabels use only codes from the reported conflicts, and leave it empty when nothing changed.";

/** The pairs that the user dismissed, with their quotes, so a new contradiction still counts. */
export function reviewedPairs(
  { sources }: ConsistencyContext,
  conflicts: ReadonlyArray<FoundConflict & Pick<Conflict, "status">>,
): string[] {
  const labels = new Map([...sources].map(([label, source]) => [source, label]));
  return conflicts.flatMap(({ status, sourceA, sourceB, statementA, statementB }) => {
    const [a, b] = [labels.get(sourceA), labels.get(sourceB)];
    if (status !== "dismissed" || !a || !b) return [];
    return [`${a} vs ${b} (${JSON.stringify(statementA)} / ${JSON.stringify(statementB)})`];
  });
}

interface ReviewHints {
  /** The labels of the decisions made after the last check. */
  readonly changed: readonly string[];
  readonly reviewed: readonly string[];
}

export function consistencyTask(
  { text, sources }: ConsistencyContext,
  { changed, reviewed }: ReviewHints,
) {
  // Constrain the provider when supported. Parse strings locally so a model that
  // echoes the prompt's brackets can still be resolved without another call.
  const label = sources.size <= 100 ? z.string().meta({ enum: [...sources.keys()] }) : z.string();
  return {
    name: "consistency_check",
    instructions,
    context:
      text +
      (changed.length ? "\nChanged labels: " + changed.join(", ") : "") +
      (reviewed.length ? "\nAlready reviewed, not contradictions: " + reviewed.join(", ") : ""),
    // The hints steer the model, but only the texts decide what contradicts.
    cacheContext: text,
    check: rejectSelfConflicts,
    clean: cleanFindings,
    schema: z.object({
      conflicts: z.array(
        z.object({
          statementA: z.string().trim().min(1).describe(LENGTHS.quote),
          labelA: label,
          statementB: z.string().trim().min(1).describe(LENGTHS.quote),
          labelB: label,
        }),
      ),
      affectedLabels: z.array(z.string()).describe("Question codes for decisions needing review"),
    }),
  };
}

interface Finding {
  readonly statementA: string;
  readonly labelA: string;
  readonly statementB: string;
  readonly labelB: string;
}
interface ConsistencyAnswer {
  conflicts: Finding[];
  affectedLabels: string[];
}

export function sourceLabel(value: string) {
  const code = value
    .trim()
    .toUpperCase()
    .replace(/^\[\s*(.*?)\s*\]$/, "$1");
  if (code === "DESCRIPTION" || code === "APRAŠYMAS") return "D";
  return code.replace(/^([QG])\s*0*(\d+)$/, "$1$2");
}

/** An answer with nothing but self-conflicts is no result. One among others is only left out. */
function rejectSelfConflicts({ conflicts }: ConsistencyAnswer): string | null {
  return conflicts.length > 0 && conflicts.every(isSelfConflict)
    ? "statementA and statementB are the same text, which is not a contradiction."
    : null;
}

const labelsOf = (conflicts: ReadonlyArray<Pick<Finding, "labelA" | "labelB">>) =>
  new Set(conflicts.flatMap(({ labelA, labelB }) => [sourceLabel(labelA), sourceLabel(labelB)]));

function cleanFindings(answer: ConsistencyAnswer): CleanAnswer<ConsistencyAnswer> {
  const conflicts = answer.conflicts.filter((conflict) => !isSelfConflict(conflict));
  const known = labelsOf(conflicts);
  const isStray = (label: string) => !known.has(sourceLabel(label));
  return {
    value: { conflicts, affectedLabels: answer.affectedLabels.filter((label) => !isStray(label)) },
    dropped: [
      ...answer.conflicts
        .filter(isSelfConflict)
        .map(
          ({ labelA, labelB, statementA }) => `self-conflict: ${labelA} / ${labelB}: ${statementA}`,
        ),
      ...new Set(answer.affectedLabels.filter(isStray).map((label) => `stray label: ${label}`)),
    ],
  };
}

/** A bad citation cannot invalidate unrelated findings or identify an arbitrary stored row. */
export function resolveFindings(
  { sources, passages }: ConsistencyContext,
  findings: readonly Finding[],
): FoundConflict[] {
  if (findings.length === 0) return [];
  const texts = [...passages].map(([label, text]) => ({ label, text: normalizeQuote(text) }));
  const resolve = (label: string, statement: string) => {
    const quote = normalizeQuote(statement);
    // Do not match the end of another word or a longer number.
    const literal = quote.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const pattern = new RegExp(`(?<![\\p{L}\\p{N}])${literal}(?![\\p{L}\\p{N}])`, "u");
    const matches = texts.filter(({ text }) => pattern.test(text));
    if (matches.some((m) => m.label === label)) return sources.get(label)!;
    // Only recover missing or repeated codes from a sufficiently specific verbatim quote.
    if (quote.length >= 12 && matches.length === 1) return sources.get(matches[0]!.label)!;
    return "unverified";
  };
  return findings.map(({ statementA, labelA, statementB, labelB }) => {
    const a = sourceLabel(labelA);
    const b = sourceLabel(labelB);
    const repeated = a === b;
    return {
      statementA,
      statementB,
      sourceA: (!repeated ? sources.get(a) : undefined) ?? resolve(a, statementA),
      sourceB: (!repeated ? sources.get(b) : undefined) ?? resolve(b, statementB),
    };
  });
}
