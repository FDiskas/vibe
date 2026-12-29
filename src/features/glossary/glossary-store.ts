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

/** The AI sees only the names of the terms, so it can add a term but never change a definition. */
export const findNewTerms = (
  existing: ReadonlyArray<Pick<GlossaryTerm, "term">>,
  incoming: ReadonlyArray<TermInput>,
): TermInput[] => {
  const known = new Set(existing.map(({ term }) => normalizeText(term)));
  return incoming.flatMap(({ term, definition }) => {
    const name = normalizeText(term);
    if (!name || !definition.trim() || known.has(name)) return [];
    known.add(name);
    return [{ term: term.trim(), definition: definition.trim() }];
  });
};

export const addNewTerms = async (
  db: Db,
  ideaId: IdeaId,
  terms: ReadonlyArray<TermInput>,
): Promise<void> => {
  for (const { term, definition } of findNewTerms(
    await loadIdeaRows(db, "glossaryTerm", ideaId),
    terms,
  )) {
    db.insert("glossaryTerm", { ideaId, term, definitionMarkdown: definition, source: "ai" });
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
