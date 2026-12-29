import { z } from "zod";
import type { Tokens } from "@/features/costs/prices";
import { usesStructuredOutput, type CompletionRequest } from "../ai-request";
import { buildPost, buildPostWithoutThinkingControl, type ProviderPost } from "./build-post";
import { requestJson } from "./http";
import { ProviderError } from "./provider-error";
import { thinkingControl } from "./thinking";
import { reportedUsage } from "./usage";

export interface Completion {
  rawResponse?: string;
  text: string;
  model: string;
  truncated?: boolean;
  usage?: Tokens | undefined;
  /** The company that ran the model, when a router such as OpenRouter tells it. */
  endpoint?: string;
  /** How the provider got the thinking budget. */
  thinkingLabel?: string;
}
const part = z.object({
  text: z.string().optional(),
  thought: z.boolean().optional(),
  type: z.string().optional(),
});
const payload = z.object({
  model: z.string().optional(),
  provider: z.string().optional().catch(undefined),
  stop_reason: z.string().nullish(),
  incomplete_details: z.object({ reason: z.string().nullish() }).nullish(),
  modelVersion: z.string().optional(),
  usage: z.unknown().optional(),
  usageMetadata: z.unknown().optional(),
  error: z.object({ message: z.string() }).nullish(),
  output: z.array(z.object({ content: z.array(part).nullish() })).optional(),
  content: z.array(part).optional(),
  candidates: z
    .array(
      z.object({
        finishReason: z.string().nullish(),
        content: z.object({ parts: z.array(part).optional() }).optional(),
      }),
    )
    .optional(),
  choices: z
    .array(
      z.object({
        finish_reason: z.string().nullish(),
        message: z.object({ content: z.string().nullish() }),
      }),
    )
    .optional(),
});
type Payload = z.infer<typeof payload>;

const REFUSED_LABEL = "valdiklį tiekėjas atmetė, riboja tik bendra išvesties riba";
const REFUSAL_STATUSES = [400, 422];

const isThinkingRefused = (error: unknown): boolean =>
  error instanceof ProviderError &&
  error.status !== null &&
  REFUSAL_STATUSES.includes(error.status) &&
  /reasoning|thinking|effort/i.test(error.message);

const isTruncated = (result: Payload): boolean =>
  result.choices?.[0]?.finish_reason === "length" ||
  result.stop_reason === "max_tokens" ||
  result.candidates?.[0]?.finishReason === "MAX_TOKENS" ||
  result.incomplete_details?.reason === "max_output_tokens";

const readText = (request: CompletionRequest, result: Payload): string => {
  const message = result.choices?.[0]?.message.content;
  if (message != null) return message;
  const parts =
    result.content ??
    result.candidates?.[0]?.content?.parts ??
    result.output?.flatMap(({ content }) => content ?? []) ??
    [];
  const texts = parts
    .filter(({ thought, type, text }) => !thought && type !== "thinking" && text)
    .map(({ text }) => text);
  // Claude can write around its searches. Then only the last block follows the schema.
  const isLastOnly =
    request.credential.provider === "anthropic" &&
    request.webSearch &&
    usesStructuredOutput(request);
  return isLastOnly ? (texts.at(-1) ?? "") : texts.join("");
};

/**
 * One paid answer per attempt. A model that refuses the thinking control refuses it before it
 * answers, which costs nothing, so the request then goes out once more without the control.
 */
export async function completeRequest(
  request: CompletionRequest,
  signal?: AbortSignal,
  onBody?: (body: string) => void,
): Promise<Completion> {
  const { fields, label } = thinkingControl(request);
  const send = (post: ProviderPost) => requestJson({ ...post, signal, onBody });
  let thinkingLabel = label;
  const response = await send(buildPost(request)).catch((error: unknown) => {
    if (Object.keys(fields).length === 0 || !isThinkingRefused(error)) throw error;
    thinkingLabel = REFUSED_LABEL;
    return send(buildPostWithoutThinkingControl(request));
  });
  const result = payload.parse(response);
  if (result.error) throw new ProviderError("ProviderError", result.error.message);
  return {
    text: readText(request, result),
    truncated: isTruncated(result),
    model: result.model ?? result.modelVersion ?? request.model,
    usage: reportedUsage(request.credential.provider, result.usage ?? result.usageMetadata),
    thinkingLabel,
    ...(result.provider && { endpoint: result.provider }),
  };
}
