import { normalizeText } from "@/lib/text";
import type { FoundConflict } from "./conflict-identity";
import type { DecisionSet } from "./decision-set";

const ASSIGNMENT =
  /^\s*(?:- )?([\p{L} ][\p{L}\d _-]{1,60})\s*[:=]\s*(true|false|taip|ne|yes|no|\d+(?:[.,]\d+)?)\s*\.?\s*$/iu;

const toValue = (assigned: string): string => {
  const value = assigned.toLowerCase().replace(",", ".");
  if (/^(?:true|yes|taip)$/.test(value)) return "true";
  return /^(?:false|no|ne)$/.test(value) ? "false" : String(Number(value));
};

/** Match exact, mutually exclusive assignments first. Semantic contradictions still need review. */
export function explicitConflicts({ decisions }: Pick<DecisionSet, "decisions">): FoundConflict[] {
  const facts = new Map<string, { source: string; value: string; line: string }>();
  const found: FoundConflict[] = [];
  for (const [source, decision] of decisions) {
    for (const line of decision.split("\n")) {
      const [, name, assigned] = ASSIGNMENT.exec(line) ?? [];
      if (!name || !assigned) continue;
      const key = normalizeText(name);
      const value = toValue(assigned);
      const previous = facts.get(key);
      if (previous && previous.value !== value)
        found.push({
          sourceA: previous.source,
          statementA: previous.line,
          sourceB: source,
          statementB: line,
        });
      facts.set(key, { source, value, line });
    }
  }
  return found;
}
