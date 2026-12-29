import { z } from "zod";
import { LENGTHS } from "@/features/ai/answer-lengths";
import type { ConsistencyContext } from "./consistency-context";
import type { FoundConflict } from "./conflict-plan";

const instructions =
  "Find real contradictions only. Copy the two conflicting quotes. Use the exact source codes without brackets or translation. Repeat a code only for conflicting quotes within one source. Prioritize changed labels. Leave affectedLabels empty when nothing changed.";

export function consistencyTask({ text, sources }: ConsistencyContext, changed: readonly string[]) {
  // Constrain the provider when supported. Parse strings locally so a model that
  // echoes the prompt's brackets can still be resolved without another call.
  const label = sources.size <= 100 ? z.string().meta({ enum: [...sources.keys()] }) : z.string();
  return {
    name: "consistency_check",
    instructions,
    context: text + (changed.length ? "\nChanged labels: " + changed.join(", ") : ""),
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

type Finding = z.infer<ReturnType<typeof consistencyTask>["schema"]>["conflicts"][number];

export function sourceLabel(value: string) {
  const code = value
    .trim()
    .toUpperCase()
    .replace(/^\[\s*(.*?)\s*\]$/, "$1");
  if (code === "DESCRIPTION" || code === "APRAŠYMAS") return "D";
  return code.replace(/^([QG])\s*0*(\d+)$/, "$1$2");
}

const normalized = (s: string) => s.normalize("NFC").toLowerCase().replace(/\s+/g, " ").trim();

/** A bad citation cannot invalidate unrelated findings or identify an arbitrary stored row. */
export function resolveFindings(
  { sources, passages }: ConsistencyContext,
  findings: readonly Finding[],
): FoundConflict[] {
  if (findings.length === 0) return [];
  const texts = [...passages].map(([label, text]) => ({ label, text: normalized(text) }));
  const resolve = (label: string, statement: string) => {
    const quote = normalized(statement);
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
