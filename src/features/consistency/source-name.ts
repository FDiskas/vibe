import { parseSource } from "./consistency-context";
import type { ConflictRows } from "./resolve-conflict";

const REMOVED = "pašalintas";

/** Tells where a statement of a conflict stands. */
export const nameSource = (source: string, { questions, glossary }: ConflictRows): string => {
  const parsed = parseSource(source);
  switch (parsed.kind) {
    case "description":
      return "Aprašymas";
    case "question":
      return `Klausimas „${questions.find(({ id }) => id === parsed.id)?.title ?? REMOVED}“`;
    case "glossary":
      return `Žodynas „${glossary.find(({ id }) => id === parsed.id)?.term ?? REMOVED}“`;
    case "unknown":
      return "Nežinomas šaltinis";
  }
};
