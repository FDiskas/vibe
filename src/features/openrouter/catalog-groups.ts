import type { JobLog } from "@/db/rows";
import { isFreeModel } from "@/features/costs/prices";
import { parseRoute } from "@/features/routing/route";
import type { CatalogModel } from "./catalog";

const MAX_RECENT = 5;

/** The OpenRouter models of the latest jobs, the newest one first. */
export const recentModelIds = (
  jobs: ReadonlyArray<Pick<JobLog, "routeJson" | "queuedAt">>,
): string[] => {
  const used = jobs
    .toSorted((a, b) => b.queuedAt.localeCompare(a.queuedAt))
    .flatMap((job) => {
      const route = parseRoute(job);
      return route?.provider === "openrouter" && route.tier !== "local"
        ? [route.models[route.tier]]
        : [];
    });
  return [...new Set(used)].slice(0, MAX_RECENT);
};

export interface CatalogGroup {
  readonly title: string;
  readonly models: ReadonlyArray<CatalogModel>;
}

/** Input and output together. A model without a fixed price comes last. */
const priceOrder = ({ price }: CatalogModel): number =>
  price ? price.rates[0] + price.rates[2] : Infinity;

const comparePrices = (a: CatalogModel, b: CatalogModel): number => {
  const [first, second] = [priceOrder(a), priceOrder(b)];
  return first === second ? a.name.localeCompare(b.name) : first - second;
};

const matches = ({ id, name }: CatalogModel, words: ReadonlyArray<string>): boolean => {
  const text = `${id} ${name}`.toLowerCase();
  return words.every((word) => text.includes(word));
};

/** Recent models first, then the free ones, then the others from the cheapest one. */
export const groupCatalog = (
  models: ReadonlyArray<CatalogModel>,
  { search, recentIds }: { readonly search: string; readonly recentIds: ReadonlyArray<string> },
): CatalogGroup[] => {
  const words = search.toLowerCase().split(/\s+/);
  const found = models.filter((model) => matches(model, words));
  const recent = recentIds.flatMap((id) => found.find((model) => model.id === id) ?? []);
  const others = found.filter((model) => !recent.includes(model)).toSorted(comparePrices);
  return [
    { title: "Neseniai naudoti", models: recent },
    { title: "Nemokami", models: others.filter(({ id }) => isFreeModel(id)) },
    { title: "Mokami, pigiausi viršuje", models: others.filter(({ id }) => !isFreeModel(id)) },
  ].filter((group) => group.models.length > 0);
};

/** Keeps the first models of all groups together, because a list of hundreds opens slowly. */
export const limitGroups = (groups: ReadonlyArray<CatalogGroup>, limit: number): CatalogGroup[] => {
  let left = limit;
  return groups.flatMap(({ title, models }) => {
    const shown = models.slice(0, left);
    left -= shown.length;
    return shown.length > 0 ? [{ title, models: shown }] : [];
  });
};
