import { z } from "zod";
import type { TokenPrice } from "@/features/costs/prices";

const TOKENS_PER_PRICE = 1e6;
/** Removes the noise of binary fractions, for example 0.060000000000000005. */
const SIGNIFICANT_DIGITS = 12;

/**
 * Dollars for one token, as text. Prices for very long prompts and for hours of the day also exist
 * (`overrides`). The jobs of this app are far shorter, and the real charge comes with each answer.
 */
export const pricingSchema = z.object({
  prompt: z.string(),
  completion: z.string(),
  input_cache_read: z.string().optional(),
  input_cache_write: z.string().optional(),
});

const perMillion = (perToken: string): number =>
  Number((Number(perToken) * TOKENS_PER_PRICE).toPrecision(SIGNIFICANT_DIGITS));

/** Null for a router that picks another model for each request. It shows -1 as its price. */
export const toTokenPrice = (pricing: z.infer<typeof pricingSchema>): TokenPrice | null => {
  const input = perMillion(pricing.prompt);
  const output = perMillion(pricing.completion);
  if (!(input >= 0 && output >= 0)) return null;
  const { input_cache_read: read, input_cache_write: write } = pricing;
  return {
    rates: [input, read === undefined ? input : perMillion(read), output],
    ...(write !== undefined && { write: perMillion(write) }),
  };
};
