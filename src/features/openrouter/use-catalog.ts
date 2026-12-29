import { useQuery, useQueryClient } from "@tanstack/react-query";
import type { z } from "zod";
import type { TokenPrice } from "@/features/costs/prices";
import { DAY_MS, msUntilRefresh } from "@/lib/refresh";
import { catalogSchema, fetchCatalog, type CatalogModel } from "./catalog";
import { fetchOffers, offersSchema } from "./offers";
import { readCopy, saveCopy } from "./stored-copy";

interface Source<Value> {
  readonly key: string;
  readonly schema: z.ZodType<Value>;
  readonly load: () => Promise<Value>;
  readonly isEnabled: boolean;
}

export interface Listing<Value> {
  readonly value: Value | undefined;
  /** When the value came from the network, or null without a value. */
  readonly savedAt: number | null;
  readonly isLoading: boolean;
  /** The last refresh failed. An older value can still be here. */
  readonly error: Error | null;
}

/** Shows the saved copy at once and renews it in the background when it is older than a day. */
const useListing = <Value>({ key, schema, load, isEnabled }: Source<Value>): Listing<Value> => {
  const client = useQueryClient();
  const liveKey = ["openrouter", key];
  const copy = useQuery({
    queryKey: ["openrouter-copy", key],
    queryFn: async () => {
      const stored = await readCopy(key, schema);
      if (stored) client.setQueryData(liveKey, stored.value, { updatedAt: stored.savedAt });
      return true;
    },
    enabled: isEnabled,
    staleTime: Infinity,
    networkMode: "always",
  });
  const live = useQuery({
    queryKey: liveKey,
    queryFn: async () => {
      const value = await load();
      await saveCopy(key, value);
      return value;
    },
    enabled: isEnabled && copy.isSuccess,
    staleTime: DAY_MS,
    refetchInterval: ({ state }) => msUntilRefresh(state.dataUpdatedAt, Date.now()),
    refetchOnReconnect: true,
    // Without a network the request must fail at once, so the screen can say so.
    networkMode: "always",
  });
  return {
    value: live.data,
    savedAt: live.data === undefined ? null : live.dataUpdatedAt,
    isLoading: isEnabled && (copy.isPending || live.isFetching),
    error: live.error,
  };
};

export const useCatalog = (isEnabled = true): Listing<CatalogModel[]> =>
  useListing({ key: "catalog", schema: catalogSchema, load: fetchCatalog, isEnabled });

/** The prices of the providers of one model. */
export const useOffers = (modelId: string, isEnabled = true): Listing<TokenPrice[]> =>
  useListing({
    key: `offers:${modelId}`,
    schema: offersSchema,
    load: () => fetchOffers(modelId),
    isEnabled,
  });
