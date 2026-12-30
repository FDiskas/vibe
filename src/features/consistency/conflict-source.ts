const DESCRIPTION_SOURCE = "description";
const QUESTION_PREFIX = "question:";
const GLOSSARY_PREFIX = "glossary:";
/** The model cited something that no decision holds. */
export const UNVERIFIED_SOURCE = "unverified";

export const questionSource = (id: string): string => `${QUESTION_PREFIX}${id}`;

/** Only a decision can be a side of a new conflict. Older checks also stored the other kinds. */
export type ConflictSource =
  | { readonly kind: "description" }
  | { readonly kind: "question"; readonly id: string }
  | { readonly kind: "glossary"; readonly id: string }
  | { readonly kind: "unknown" };

export const parseSource = (source: string): ConflictSource => {
  if (source === DESCRIPTION_SOURCE) return { kind: "description" };
  if (source.startsWith(QUESTION_PREFIX)) {
    return { kind: "question", id: source.slice(QUESTION_PREFIX.length) };
  }
  if (source.startsWith(GLOSSARY_PREFIX)) {
    return { kind: "glossary", id: source.slice(GLOSSARY_PREFIX.length) };
  }
  return { kind: "unknown" };
};
