import { z } from "zod";
import type { Conflict } from "@/db/rows";
import { LENGTHS } from "@/features/ai/answer-lengths";
import { MIN_CONFIDENCE, type CleanAnswer } from "@/features/ai/run-ai-task";
import type { Finding } from "./check-record";
import { anchorStatement, normalizeQuote } from "./claim";
import {
  isSelfConflict,
  isSettled,
  uniqueConflicts,
  type FoundConflict,
} from "./conflict-identity";
import { UNVERIFIED_SOURCE } from "./conflict-source";
import type { DecisionSet } from "./decision-set";
import { CONFLICT_SIDES, type ConflictSide } from "@/shared/statuses";

/** The pre-check looks for the same thing, so it gets the same border. */
export const CONTRADICTION_RULE = `Two decisions contradict only when a product cannot follow both at once. Decisions that explain the same mechanism at different levels of detail complement each other and are not a contradiction.
Not a contradiction: "Notes sync between the devices of one user" and "Sync sends encrypted changes through a relay server every 30 seconds". The second one only tells how the first one works.
A contradiction: "Notes sync through a server" and "Notes never leave the device".`;

const instructions = `Compare the accepted product decisions with each other. Each one stands after its code.
${CONTRADICTION_RULE}
Copy the two conflicting quotes. They must be different texts. Use the exact source codes without brackets or translation. Repeat a code only for conflicting quotes within one decision. The user already settled the pairs that are listed as settled, so do not report them again in any wording. Prioritize changed labels. In affectedLabels use only codes from the reported conflicts, and leave it empty when nothing changed. For each conflict name its topic and recommend the statement that fits the other decisions better.`;

/**
 * The pairs that the user resolved or rejected. A quote stands here only while the decision still
 * holds it, so the text that a resolution replaced never comes back to the model.
 */
export function settledPairs(
  { sources, decisions }: DecisionSet,
  conflicts: ReadonlyArray<FoundConflict & Pick<Conflict, "status">>,
): string[] {
  const labels = new Map([...sources].map(([label, source]) => [source, label]));
  const isCurrent = (source: string, statement: string) =>
    normalizeQuote(decisions.get(source) ?? "").includes(normalizeQuote(statement));
  const pairs = conflicts
    .filter(isSettled)
    .flatMap(({ sourceA, sourceB, statementA, statementB }) => {
      const [a, b] = [labels.get(sourceA), labels.get(sourceB)];
      if (!a || !b) return [];
      const isQuoted = isCurrent(sourceA, statementA) && isCurrent(sourceB, statementB);
      const quotes = ` (${JSON.stringify(statementA)} / ${JSON.stringify(statementB)})`;
      return [`${a} vs ${b}${isQuoted ? quotes : ""}`];
    });
  return [...new Set(pairs)];
}

interface CheckHints {
  /** The labels of the decisions made after the last check. */
  readonly changed: readonly string[];
  readonly settled: readonly string[];
}

const confidence = z.number().nullish();

export function consistencyTask({ text, sources }: DecisionSet, { changed, settled }: CheckHints) {
  // Constrain the provider when supported. Parse strings locally so a model that
  // echoes the prompt's brackets can still be resolved without another call.
  const label = sources.size <= 100 ? z.string().meta({ enum: [...sources.keys()] }) : z.string();
  return {
    name: "consistency_check",
    instructions,
    context:
      text +
      (changed.length ? "\n\nChanged labels: " + changed.join(", ") : "") +
      (settled.length ? "\n\nSettled pairs: " + settled.join(", ") : ""),
    // The hints steer the model, but only the decisions decide what contradicts.
    cacheContext: text,
    check: rejectSelfConflicts,
    // The user verifies an unsure finding. Without a finding there is nothing to verify.
    acceptsUnsure: ({ conflicts }: ConsistencyAnswer) => conflicts.length > 0,
    clean: cleanFindings,
    schema: z.object({
      conflicts: z.array(
        z.object({
          statementA: z.string().trim().min(1).describe(LENGTHS.quote),
          labelA: label,
          statementB: z.string().trim().min(1).describe(LENGTHS.quote),
          labelB: label,
          topic: z.string().nullish().describe(LENGTHS.conflictTopic),
          recommended: z.enum(CONFLICT_SIDES).nullish().describe("The better statement"),
          recommendedReason: z.string().nullish().describe(LENGTHS.optionWhy),
          confidence: confidence.describe(
            "From 0 to 1: how certain it is that a product cannot follow both decisions.",
          ),
        }),
      ),
      affectedLabels: z.array(z.string()).describe("Question codes for decisions needing review"),
      confidence,
    }),
  };
}

interface CitedFinding {
  readonly statementA: string;
  readonly labelA: string;
  readonly statementB: string;
  readonly labelB: string;
  readonly topic?: string | null | undefined;
  readonly recommended?: ConflictSide | null | undefined;
  readonly recommendedReason?: string | null | undefined;
  readonly confidence?: number | null | undefined;
}
interface ConsistencyAnswer {
  conflicts: CitedFinding[];
  affectedLabels: string[];
  confidence?: number | null | undefined;
}

export const sourceLabel = (value: string): string =>
  value
    .trim()
    .toUpperCase()
    .replace(/^\[\s*(.*?)\s*\]$/, "$1")
    .replace(/^Q\s*0*(\d+)$/, "Q$1");

/** An answer with nothing but self-conflicts is no result. One among others is only left out. */
function rejectSelfConflicts({ conflicts }: ConsistencyAnswer): string | null {
  return conflicts.length > 0 && conflicts.every(isSelfConflict)
    ? "statementA and statementB are the same text, which is not a contradiction."
    : null;
}

const labelsOf = (conflicts: ReadonlyArray<Pick<CitedFinding, "labelA" | "labelB">>) =>
  new Set(conflicts.flatMap(({ labelA, labelB }) => [sourceLabel(labelA), sourceLabel(labelB)]));

/** A finding is never surer than the answer that holds it. */
const withAnswerConfidence =
  (answer: ConsistencyAnswer) =>
  (finding: CitedFinding): CitedFinding => ({
    ...finding,
    confidence: Math.min(finding.confidence ?? 1, answer.confidence ?? 1),
  });

function cleanFindings(answer: ConsistencyAnswer): CleanAnswer<ConsistencyAnswer> {
  const conflicts = answer.conflicts.filter((conflict) => !isSelfConflict(conflict));
  const known = labelsOf(conflicts);
  const isStray = (label: string) => !known.has(sourceLabel(label));
  return {
    value: {
      conflicts: conflicts.map(withAnswerConfidence(answer)),
      affectedLabels: answer.affectedLabels.filter((label) => !isStray(label)),
    },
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

/** Finds the decision of a quote whose label is missing, repeated or unknown. */
const createSourceSearch = ({ sources, decisions }: DecisionSet) => {
  const texts = [...sources].map(([label, source]) => ({
    label,
    source,
    text: normalizeQuote(decisions.get(source) ?? ""),
  }));
  return (label: string, statement: string): string => {
    const quote = normalizeQuote(statement);
    // Do not match the end of another word or a longer number.
    const literal = quote.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const pattern = new RegExp(`(?<![\\p{L}\\p{N}])${literal}(?![\\p{L}\\p{N}])`, "u");
    const matches = texts.filter(({ text }) => pattern.test(text));
    const cited = matches.find((match) => match.label === label);
    if (cited) return cited.source;
    // Only recover missing or repeated codes from a sufficiently specific verbatim quote.
    const [only] = matches;
    return only && quote.length >= 12 && matches.length === 1 ? only.source : UNVERIFIED_SOURCE;
  };
};

/** The sentence of the decision replaces the quote, so another quote of it finds the same pair. */
const anchorFinding = (finding: Finding, { decisions }: DecisionSet): Finding => {
  // Inside one decision both quotes could lead to the same sentence.
  if (finding.sourceA === finding.sourceB) return finding;
  const anchor = (source: string, statement: string): string => {
    const decision = decisions.get(source);
    return decision === undefined ? statement : anchorStatement(statement, decision);
  };
  return {
    ...finding,
    statementA: anchor(finding.sourceA, finding.statementA),
    statementB: anchor(finding.sourceB, finding.statementB),
  };
};

/** Left out when the model gave none, so that the app can find an advice of its own. */
const adviceOf = ({
  topic,
  recommended,
  recommendedReason,
}: Pick<CitedFinding, "topic" | "recommended" | "recommendedReason">) => ({
  ...(topic?.trim() && { topic: topic.trim() }),
  ...(recommended && { recommendedSide: recommended }),
  ...(recommended && recommendedReason?.trim() && { recommendedReason: recommendedReason.trim() }),
});

/** A bad citation cannot invalidate unrelated findings or identify an arbitrary stored row. */
export function resolveFindings(set: DecisionSet, cited: readonly CitedFinding[]): Finding[] {
  const search = createSourceSearch(set);
  const findings = cited.map(({ statementA, labelA, statementB, labelB, ...rest }) => {
    const a = sourceLabel(labelA);
    const b = sourceLabel(labelB);
    const byLabel = (label: string) => (a === b ? undefined : set.sources.get(label));
    return anchorFinding(
      {
        statementA,
        statementB,
        sourceA: byLabel(a) ?? search(a, statementA),
        sourceB: byLabel(b) ?? search(b, statementB),
        isUncertain: (rest.confidence ?? 1) < MIN_CONFIDENCE,
        ...adviceOf(rest),
      },
      set,
    );
  });
  return uniqueConflicts(findings.filter((finding) => !isSelfConflict(finding)));
}
