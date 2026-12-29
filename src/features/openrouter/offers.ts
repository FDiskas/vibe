import { z } from "zod";
import { requestJson } from "@/features/ai/providers/http";
import { tokenPriceSchema } from "@/features/costs/price-snapshot";
import type { TokenPrice } from "@/features/costs/prices";
import { HOUR_MS } from "@/lib/refresh";
import { API_URL } from "./catalog";
import { pricingSchema, toTokenPrice } from "./token-price";

const endpointsSchema = z.object({
  data: z.object({
    endpoints: z.array(
      z.object({
        pricing: pricingSchema,
        /** Set for a tier that a request must ask for, such as "flex" or "priority". */
        service_tier: z.string().nullish(),
      }),
    ),
  }),
});

export const offersSchema = z.array(tokenPriceSchema);

interface Saved<Value> {
  readonly value: Value | undefined;
  readonly savedAt: number | null;
}

/**
 * The offers that belong to the catalog, or null when only older ones are known. Old offers next
 * to a new catalog price would hide that price. Both lists renew together, so an hour is enough.
 */
export const offersInForce = (
  offers: Saved<TokenPrice[]>,
  catalogSavedAt: number | null,
): TokenPrice[] | null =>
  offers.value && (offers.savedAt ?? 0) >= (catalogSavedAt ?? 0) - HOUR_MS ? offers.value : null;

const compareOffers = (a: TokenPrice, b: TokenPrice): number => {
  const difference = a.rates.map((rate, index) => rate - (b.rates[index] ?? 0)).find(Boolean);
  return difference ?? (a.write ?? 0) - (b.write ?? 0);
};

/** Each different price once and in a fixed order, so equal offers stay equal. */
export const parseOffers = (payload: unknown): TokenPrice[] => {
  const prices = endpointsSchema
    .parse(payload)
    .data.endpoints.filter(({ service_tier: tier }) => !tier)
    .flatMap(({ pricing }) => toTokenPrice(pricing) ?? []);
  const unique = new Map(prices.map((price) => [JSON.stringify(price), price]));
  return [...unique.values()].toSorted(compareOffers);
};

export const fetchOffers = async (modelId: string): Promise<TokenPrice[]> => {
  const path = modelId.split("/").map(encodeURIComponent).join("/");
  return parseOffers(
    await requestJson({ url: `${API_URL}/models/${path}/endpoints`, headers: {} }),
  );
};
