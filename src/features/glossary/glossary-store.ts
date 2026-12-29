import type { Db } from "@/db/evolu";
import { loadIdeaRows } from "@/db/queries";
import type { GlossaryTerm } from "@/db/rows";
import type { GlossaryTermId, IdeaId } from "@/db/schema";
import { toFlag } from "@/db/values";
import { normalizeText } from "@/lib/text";

export interface TermInput {
  readonly term: string;
  readonly definition: string;
}

export interface GlossaryMerge {
  readonly added: TermInput[];
  readonly changed: Array<{
    readonly id: GlossaryTermId;
    readonly definition: string;
  }>;
}

/** AI terms extend the glossary but never overwrite a definition that the user wrote. */
export const planGlossaryMerge = (
  existing: ReadonlyArray<Pick<GlossaryTerm, "id" | "term" | "definitionMarkdown" | "source">>,
  incoming: ReadonlyArray<TermInput>,
): GlossaryMerge => {
  const byName = new Map(existing.map((row) => [normalizeText(row.term), row]));
  const plan: GlossaryMerge = { added: [], changed: [] };
  const seen = new Set<string>();
  for (const { term, definition } of incoming) {
    const name = normalizeText(term);
    if (!name || !definition.trim() || seen.has(name)) continue;
    seen.add(name);
    const current = byName.get(name);
    if (!current) plan.added.push({ term: term.trim(), definition: definition.trim() });
    else if (current.source === "ai" && current.definitionMarkdown !== definition.trim()) {
      plan.changed.push({ id: current.id, definition: definition.trim() });
    }
  }
  return plan;
};

export const mergeGlossary = async (
  db: Db,
  ideaId: IdeaId,
  terms: ReadonlyArray<TermInput>,
): Promise<void> => {
  const plan = planGlossaryMerge(await loadIdeaRows(db, "glossaryTerm", ideaId), terms);
  for (const { term, definition } of plan.added) {
    db.insert("glossaryTerm", {
      ideaId,
      term,
      definitionMarkdown: definition,
      source: "ai",
    });
  }
  for (const { id, definition } of plan.changed) {
    db.update("glossaryTerm", { id, definitionMarkdown: definition });
  }
};

export const saveManualTerm = (
  db: Db,
  ideaId: IdeaId,
  { id, term, definition }: TermInput & { readonly id: GlossaryTermId | null },
): void => {
  const values = {
    term: term.trim(),
    definitionMarkdown: definition.trim(),
    source: "manual" as const,
  };
  if (id) db.update("glossaryTerm", { id, ...values });
  else db.insert("glossaryTerm", { ideaId, ...values });
};

export const setTermDeleted = (db: Db, id: GlossaryTermId, isDeleted: boolean): void => {
  db.update("glossaryTerm", { id, isDeleted: toFlag(isDeleted) });
};
