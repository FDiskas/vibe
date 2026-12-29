import type { CatalogEntry } from "./hub-catalog";
import type { LocalModel } from "./local-model";

type Searchable = Pick<LocalModel, "id" | "name" | "vision">;

const VISION_WORDS = "vision vaizdai vaizdų";

const isMatch = ({ id, name, vision }: Searchable, words: ReadonlyArray<string>): boolean => {
  const text = `${id} ${name} ${vision ? VISION_WORDS : ""}`.toLowerCase();
  return words.every((word) => text.includes(word));
};

export const searchModels = <Model extends Searchable>(
  models: ReadonlyArray<Model>,
  search: string,
): Model[] => {
  const words = search.trim().toLowerCase().split(/\s+/);
  return models.filter((model) => isMatch(model, words));
};

/** The app asks for the files of this many matches, because each one is a request. */
export const MAX_MATCHES = 24;

export interface CatalogMatches {
  readonly entries: ReadonlyArray<CatalogEntry>;
  readonly hiddenCount: number;
}

/** The matches that the app does not know yet, the most used first. */
export const matchCatalog = (
  catalog: ReadonlyArray<CatalogEntry>,
  search: string,
  known: ReadonlyArray<Pick<LocalModel, "id">>,
): CatalogMatches => {
  if (!search.trim()) return { entries: [], hiddenCount: 0 };
  const knownIds = new Set(known.map(({ id }) => id));
  const matches = searchModels(catalog, search).filter(({ id }) => !knownIds.has(id));
  return {
    entries: matches.slice(0, MAX_MATCHES),
    hiddenCount: Math.max(0, matches.length - MAX_MATCHES),
  };
};
