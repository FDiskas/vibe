import type { Tokens } from "@/features/costs/prices";
import type { ProviderId } from "@/shared/providers";
import { z } from "zod";

const n = z.number().nonnegative().nullish();
const details = z.object({ cached_tokens: n, reasoning_tokens: n }).nullish();
const usageSchema = z.object({
  input_tokens: n,
  output_tokens: n,
  cache_read_input_tokens: n,
  cache_creation_input_tokens: n,
  input_tokens_details: details,
  output_tokens_details: details,
  prompt_tokens: n,
  completion_tokens: n,
  prompt_tokens_details: details,
  completion_tokens_details: details,
  cost: n,
  promptTokenCount: n,
  candidatesTokenCount: n,
  cachedContentTokenCount: n,
  thoughtsTokenCount: n,
});
/** Normalize inclusive token counts. Anthropic excludes cache reads and writes from input.
 * Gemini reports thinking separately, OpenAI already includes it in output. */
export function reportedUsage(provider: ProviderId, raw: unknown): Tokens | undefined {
  const parsed = usageSchema.safeParse(raw);
  if (!parsed.success) return;
  const u = parsed.data;
  const input = u.input_tokens ?? u.prompt_tokens ?? u.promptTokenCount;
  const output = u.output_tokens ?? u.completion_tokens ?? u.candidatesTokenCount;
  if (input == null || output == null) return;
  const cached =
    u.cache_read_input_tokens ??
    u.cachedContentTokenCount ??
    u.input_tokens_details?.cached_tokens ??
    u.prompt_tokens_details?.cached_tokens ??
    0;
  const writes = u.cache_creation_input_tokens ?? 0;
  return {
    input: input + (provider === "anthropic" ? cached + writes : 0),
    output: output + (provider === "gemini" ? (u.thoughtsTokenCount ?? 0) : 0),
    cached,
    writes,
    reasoning:
      u.thoughtsTokenCount ??
      u.output_tokens_details?.reasoning_tokens ??
      u.completion_tokens_details?.reasoning_tokens ??
      undefined,
    usd: u.cost ?? undefined,
  };
}
