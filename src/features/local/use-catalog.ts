import { useQueries, useQuery, type UseQueryResult } from "@tanstack/react-query";
import { useDebounced } from "@/lib/use-debounced";
import { matchCatalog, searchModels } from "./catalog-search";
import { curatedModelsFor } from "./curated-models";
import type { DeviceInfo } from "./device-info";
import { loadCatalog, loadCatalogModel } from "./hub-catalog";
import { readKnownModels } from "./known-models";
import type { LocalModel } from "./local-model";

const FRESH_MS = 24 * 60 * 60 * 1000;
const TYPING_PAUSE_MS = 400;

const summarize = (results: ReadonlyArray<UseQueryResult<LocalModel | null>>) => ({
  models: results.flatMap(({ data }) => data ?? []),
  pendingCount: results.filter(({ isPending }) => isPending).length,
  unusableCount: results.filter(({ data, isError }) => data === null || isError).length,
});

/** The verified models at once, and for a search also the matches of the live registry. */
export const useCatalog = (device: DeviceInfo, search: string) => {
  const settledSearch = useDebounced(search.trim(), TYPING_PAUSE_MS);
  const isSearching = settledSearch !== "";
  const catalog = useQuery({
    queryKey: ["local-catalog"],
    queryFn: loadCatalog,
    enabled: isSearching,
    staleTime: FRESH_MS,
  });
  const known = [...curatedModelsFor(device), ...readKnownModels()];
  const { entries, hiddenCount } = matchCatalog(catalog.data ?? [], settledSearch, known);
  const hasF16 = device.hasF16 === true;
  const details = useQueries({
    queries: entries.map((entry) => ({
      queryKey: ["local-catalog-model", entry.id, hasF16],
      queryFn: () => loadCatalogModel(entry, hasF16),
      staleTime: FRESH_MS,
    })),
    combine: summarize,
  });
  return {
    ...details,
    models: [...searchModels(known, search), ...details.models],
    hiddenCount,
    isLoading: catalog.isFetching || search.trim() !== settledSearch,
    error: catalog.error,
  };
};
