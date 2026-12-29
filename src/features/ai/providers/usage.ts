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
  total_tokens: n,
  cost: n,
  promptTokenCount: n,
  candidatesTokenCount: n,
  cachedContentTokenCount: n,
  thoughtsTokenCount: n,
  toolUsePromptTokenCount: n,
  totalTokenCount: n,
});
type Usage = z.infer<typeof usageSchema>;

interface Counts {
  readonly input: number;
  readonly output: number;
  readonly inputDerived?: true;
}

/** Fills in one missing count from the total. Null when the provider did not tell enough. */
const completeCounts = (
  input: number | null,
  output: number | null,
  total: number | null,
): Counts | null => {
  // No request has an empty prompt, so a reported 0 is a missing count.
  if (input) {
    const known = output ?? (total === null ? null : total - input);
    return known === null || known < 0 ? null : { input, output: known };
  }
  if (output === null || total === null || total <= output) return null;
  return { input: total - output, output, inputDerived: true };
};

/** Gemini counts thoughts and the prompts of its tools apart from the prompt and the answer. */
const geminiCounts = (u: Usage): Counts | null => {
  const thoughts = u.thoughtsTokenCount ?? 0;
  const answer = u.candidatesTokenCount;
  return completeCounts(
    u.promptTokenCount ?? null,
    answer == null ? null : answer + thoughts,
    u.totalTokenCount == null ? null : u.totalTokenCount - (u.toolUsePromptTokenCount ?? 0),
  );
};

/** Anthropic excludes cache reads and writes from the input. OpenAI counts thoughts as output. */
const inclusiveCounts = (provider: ProviderId, u: Usage): Counts | null => {
  const cacheTokens =
    provider === "anthropic"
      ? (u.cache_read_input_tokens ?? 0) + (u.cache_creation_input_tokens ?? 0)
      : 0;
  const input = u.input_tokens ?? u.prompt_tokens;
  return completeCounts(
    input == null ? null : input + cacheTokens,
    u.output_tokens ?? u.completion_tokens ?? null,
    u.total_tokens ?? null,
  );
};

/** Normalizes to inclusive counts: input with its cached part, output with its thoughts. */
export function reportedUsage(provider: ProviderId, raw: unknown): Tokens | undefined {
  const parsed = usageSchema.safeParse(raw);
  if (!parsed.success) return;
  const u = parsed.data;
  const counts = provider === "gemini" ? geminiCounts(u) : inclusiveCounts(provider, u);
  if (!counts) return;
  return {
    ...counts,
    cached:
      u.cache_read_input_tokens ??
      u.cachedContentTokenCount ??
      u.input_tokens_details?.cached_tokens ??
      u.prompt_tokens_details?.cached_tokens ??
      0,
    writes: u.cache_creation_input_tokens ?? 0,
    reasoning:
      u.thoughtsTokenCount ??
      u.output_tokens_details?.reasoning_tokens ??
      u.completion_tokens_details?.reasoning_tokens ??
      undefined,
    usd: u.cost ?? undefined,
  };
}
