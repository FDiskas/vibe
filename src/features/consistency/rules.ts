import type { Question, GlossaryTerm } from "@/db/rows";
import { resolvedQuestions } from "@/features/ai/idea-context";
import type { FoundConflict } from "./conflict-identity";
import { normalizeText } from "@/lib/text";
import { questionSource } from "./consistency-context";

/** Match exact, mutually exclusive assignments first. Semantic contradictions still need review. */
export function explicitConflicts(
  description: string,
  questions: readonly Question[],
  glossary: readonly GlossaryTerm[],
) {
  const facts = new Map<string, { source: string; value: string; line: string }>();
  const found: FoundConflict[] = [];
  function inspect(source: string, body: string) {
    for (const line of body.split("\n")) {
      const match =
        /^\s*(?:- )?([\p{L} ][\p{L}\d _-]{1,60})\s*[:=]\s*(true|false|taip|ne|yes|no|\d+(?:[.,]\d+)?)\s*\.?\s*$/iu.exec(
          line,
        );
      if (!match) continue;
      const key = normalizeText(match[1]!);
      const assignment = match[2]!.toLowerCase().replace(",", ".");
      const value = /^(?:true|yes|taip)$/.test(assignment)
        ? "true"
        : /^(?:false|no|ne)$/.test(assignment)
          ? "false"
          : String(Number(assignment));
      const previous = facts.get(key);
      if (previous && previous.value !== value) {
        found.push({
          sourceA: previous.source,
          statementA: previous.line,
          sourceB: source,
          statementB: line,
        });
      }
      facts.set(key, { source, value, line });
    }
  }
  inspect("description", description);
  for (const q of resolvedQuestions(questions))
    inspect(questionSource(q.id), q.decisionMarkdown ?? "");
  for (const term of glossary)
    inspect("glossary:" + term.id, term.term + ": " + term.definitionMarkdown);
  return found;
}
