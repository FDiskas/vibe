import { chat, EventType, type AnyTextAdapter, type StreamChunk } from "@tanstack/ai";
import { ANTHROPIC_MODELS, createAnthropicChat } from "@tanstack/ai-anthropic";
import { webSearchTool as anthropicSearchTool } from "@tanstack/ai-anthropic/tools";
import { createGeminiChat } from "@tanstack/ai-gemini";
import { googleSearchTool } from "@tanstack/ai-gemini/tools";
import { createOpenaiChat } from "@tanstack/ai-openai";
import { openaiCompatibleText } from "@tanstack/ai-openai/compatible";
import { webSearchTool as openAiSearchTool } from "@tanstack/ai-openai/tools";
import { createOpenRouterText } from "@tanstack/ai-openrouter";
import { webSearchTool as openRouterSearchTool } from "@tanstack/ai-openrouter/tools";
import type { CompletionRequest } from "@/shared/ai-contract";
import type { KeyProviderId } from "@/shared/providers";
import { ProviderError } from "./provider-error";

const MAX_SEARCHES = 6;
/** Local servers such as Ollama need no key, but the client library rejects an empty one. */
const NO_KEY_PLACEHOLDER = "none";

/** The user picks models at run time, so ids go beyond the literal types of the library. */
type ModelOf<Factory extends (model: never, ...rest: never[]) => unknown> = Parameters<Factory>[0];

interface ChatSetup {
  readonly adapter: AnyTextAdapter;
  readonly searchTools: ReadonlyArray<unknown>;
  readonly modelOptions?: Record<string, unknown>;
}

const setups: Record<KeyProviderId, (request: CompletionRequest) => ChatSetup> = {
  openai: ({ model, credential }) => ({
    adapter: createOpenaiChat(model as ModelOf<typeof createOpenaiChat>, credential.secret),
    searchTools: [openAiSearchTool({ type: "web_search" })],
    modelOptions: { store: false },
  }),
  anthropic: ({ model, credential }) => ({
    adapter: createAnthropicChat(model as (typeof ANTHROPIC_MODELS)[number], credential.secret),
    searchTools: [
      anthropicSearchTool({
        type: "web_search_20250305",
        name: "web_search",
        max_uses: MAX_SEARCHES,
      }),
    ],
  }),
  gemini: ({ model, credential }) => ({
    adapter: createGeminiChat(model as ModelOf<typeof createGeminiChat>, credential.secret),
    searchTools: [googleSearchTool()],
  }),
  openrouter: ({ model, credential }) => ({
    adapter: createOpenRouterText(model as ModelOf<typeof createOpenRouterText>, credential.secret),
    searchTools: [openRouterSearchTool()],
  }),
  custom: ({ model, credential }) => ({
    adapter: openaiCompatibleText(model, {
      baseURL: credential.baseUrl ?? "",
      apiKey: credential.secret || NO_KEY_PLACEHOLDER,
      fetchOptions: { redirect: "error" },
    }),
    searchTools: [],
  }),
};

/** Anthropic search answers carry citations, which its API does not combine with a JSON format. */
const usesNativeFormat = ({ credential, capabilities, webSearch }: CompletionRequest): boolean =>
  capabilities.structuredOutput && !(credential.provider === "anthropic" && webSearch);

const UNFINISHED_REASONS: Record<string, string> = {
  length: "The answer reached the token limit.",
  content_filter: "The provider refused to answer.",
};

const collectText = async (stream: AsyncIterable<StreamChunk>): Promise<string> => {
  let text = "";
  for await (const chunk of stream) {
    if (chunk.type === EventType.TEXT_MESSAGE_CONTENT) text += chunk.delta;
    if (chunk.type === EventType.RUN_ERROR) {
      const status = Number(chunk.code);
      throw new ProviderError(
        chunk.code ? `ProviderError ${chunk.code}` : "ProviderError",
        chunk.message,
        Number.isInteger(status) ? status : null,
      );
    }
    if (chunk.type === EventType.RUN_FINISHED) {
      const problem = UNFINISHED_REASONS[chunk.finishReason ?? ""];
      if (problem) throw new ProviderError(`Unfinished: ${chunk.finishReason}`, problem);
    }
  }
  return text;
};

export const completeWithApi = (
  provider: KeyProviderId,
  request: CompletionRequest,
  signal: AbortSignal | undefined,
): Promise<string> => {
  const { adapter, searchTools, modelOptions } = setups[provider](request);
  const abortController = new AbortController();
  signal?.addEventListener("abort", () => abortController.abort(signal.reason), { once: true });

  const options = {
    adapter,
    threadId: crypto.randomUUID(),
    stream: true as const,
    abortController,
    systemPrompts: [request.system],
    messages: [
      {
        role: "user" as const,
        content: [
          { type: "text" as const, content: request.user },
          ...request.images.map((image) => ({
            type: "image" as const,
            source: {
              type: "data" as const,
              value: image.base64,
              mimeType: image.mimeType,
            },
          })),
        ],
      },
    ],
    tools: request.webSearch ? searchTools : [],
    ...(modelOptions && { modelOptions }),
    ...(request.output && usesNativeFormat(request) && { outputSchema: request.output.schema }),
  };
  return collectText(chat(options as Parameters<typeof chat>[0]) as AsyncIterable<StreamChunk>);
};
