import { z } from "zod";
import type { Tokens } from "@/features/costs/prices";
import type { CompletionRequest } from "../ai-request";
import { requestJson } from "./http";
import { ProviderError } from "./provider-error";
import { nemotronReasoning } from "../output-limit";
import { reportedUsage } from "./usage";

export interface Completion {
  rawResponse?: string;
  text: string;
  model: string;
  truncated?: boolean;
  usage?: Tokens | undefined;
}
const part = z.object({
  text: z.string().optional(),
  thought: z.boolean().optional(),
  type: z.string().optional(),
});
const payload = z.object({
  model: z.string().optional(),
  stop_reason: z.string().nullish(),
  incomplete_details: z.object({ reason: z.string().nullish() }).nullish(),
  modelVersion: z.string().optional(),
  usage: z.unknown().optional(),
  usageMetadata: z.unknown().optional(),
  error: z.object({ message: z.string() }).nullish(),
  output: z.array(z.object({ content: z.array(part).optional() })).optional(),
  content: z.array(part).optional(),
  candidates: z
    .array(
      z.object({
        finishReason: z.string().nullish(),
        content: z.object({ parts: z.array(part) }).optional(),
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
const buildPost = (request: CompletionRequest) => {
  const {
    model,
    credential,
    system,
    user,
    images,
    webSearch,
    output,
    capabilities,
    maxTokens = 1024,
  } = request;
  const { provider, secret, baseUrl } = credential;
  const format = output && capabilities.structuredOutput ? output : null;
  const urls = images.map((i) => "data:" + i.mimeType + ";base64," + i.base64);
  const auth: Record<string, string> = secret ? { authorization: "Bearer " + secret } : {};
  switch (provider) {
    case "openai":
      return {
        url: "https://api.openai.com/v1/responses",
        headers: auth,
        body: {
          model,
          store: false,
          instructions: system,
          max_output_tokens: maxTokens,
          input: [
            {
              role: "user",
              content: [
                { type: "input_text", text: user },
                ...urls.map((image_url) => ({ type: "input_image", image_url })),
              ],
            },
          ],
          ...(webSearch && { tools: [{ type: "web_search" }] }),
          ...(format && { text: { format: { type: "json_schema", ...format, strict: true } } }),
        },
      };
    case "anthropic":
      return {
        url: "https://api.anthropic.com/v1/messages",
        headers: {
          "x-api-key": secret,
          "anthropic-version": "2023-06-01",
          "anthropic-dangerous-direct-browser-access": "true",
        },
        body: {
          model,
          max_tokens: maxTokens,
          system: [{ type: "text", text: system, cache_control: { type: "ephemeral" } }],
          messages: [
            {
              role: "user",
              content: [
                { type: "text", text: user },
                ...images.map((i) => ({
                  type: "image",
                  source: { type: "base64", media_type: i.mimeType, data: i.base64 },
                })),
              ],
            },
          ],
          ...(webSearch && {
            tools: [{ type: "web_search_20250305", name: "web_search", max_uses: 3 }],
          }),
          ...(format &&
            !webSearch && {
              output_config: { format: { type: "json_schema", schema: format.schema } },
            }),
        },
      };
    case "gemini":
      return {
        url:
          "https://generativelanguage.googleapis.com/v1beta/models/" +
          encodeURIComponent(model) +
          ":generateContent",
        headers: { "x-goog-api-key": secret },
        body: {
          systemInstruction: { parts: [{ text: system }] },
          contents: [
            {
              role: "user",
              parts: [
                { text: user },
                ...images.map((i) => ({ inlineData: { mimeType: i.mimeType, data: i.base64 } })),
              ],
            },
          ],
          generationConfig: {
            maxOutputTokens: maxTokens,
            ...(format && {
              responseMimeType: "application/json",
              responseJsonSchema: format.schema,
            }),
          },
          ...(webSearch && { tools: [{ google_search: {} }] }),
        },
      };
    default:
      return {
        url:
          (provider === "openrouter"
            ? "https://openrouter.ai/api/v1"
            : baseUrl?.replace(/\/$/, "")) + "/chat/completions",
        headers: auth,
        body: {
          model,
          max_tokens: maxTokens,
          reasoning: nemotronReasoning(request),
          messages: [
            { role: "system", content: system },
            {
              role: "user",
              content: urls.length
                ? [
                    { type: "text", text: user },
                    ...urls.map((url) => ({ type: "image_url", image_url: { url } })),
                  ]
                : user,
            },
          ],
          ...(webSearch &&
            provider === "openrouter" && { plugins: [{ id: "web", max_results: 3 }] }),
          ...(format && {
            response_format: { type: "json_schema", json_schema: { ...format, strict: true } },
          }),
        },
      };
  }
};
/** One fetch per attempt. Keep the provider's raw usage fields until normalization. */
export async function completeRequest(
  request: CompletionRequest,
  signal?: AbortSignal,
  onBody?: (body: string) => void,
): Promise<Completion> {
  const post = buildPost(request);
  const result = payload.parse(
    await requestJson({ ...post, headers: post.headers as Record<string, string>, signal, onBody }),
  );
  if (result.error) throw new ProviderError("ProviderError", result.error.message);
  const parts =
    result.content ??
    result.candidates?.[0]?.content?.parts ??
    result.output?.flatMap((o) => o.content ?? []) ??
    [];
  const text =
    result.choices?.[0]?.message.content ??
    parts
      .filter((p) => !p.thought && p.type !== "thinking")
      .map((p) => p.text)
      .join("");
  return {
    text,
    truncated:
      result.choices?.[0]?.finish_reason === "length" ||
      result.stop_reason === "max_tokens" ||
      result.candidates?.[0]?.finishReason === "MAX_TOKENS" ||
      result.incomplete_details?.reason === "max_output_tokens",
    model: result.model ?? result.modelVersion ?? request.model,
    usage: reportedUsage(request.credential.provider, result.usage ?? result.usageMetadata),
  };
}
