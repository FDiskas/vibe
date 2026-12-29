import { usesStructuredOutput, type CompletionRequest } from "../ai-request";
import { outputCap, thinkingControl, type ThinkingControl } from "./thinking";

export interface ProviderPost {
  readonly url: string;
  readonly headers: Record<string, string>;
  readonly body: Record<string, unknown>;
}

interface PostParts {
  readonly request: CompletionRequest;
  readonly thinking: ThinkingControl["fields"];
  readonly maxTokens: number;
  /** The only copy of the answer schema, or null when the model takes none. */
  readonly format: CompletionRequest["output"];
}

const bearer = (secret: string): Record<string, string> =>
  secret ? { authorization: `Bearer ${secret}` } : {};

const imageUrls = ({ images }: CompletionRequest): string[] =>
  images.map(({ mimeType, base64 }) => `data:${mimeType};base64,${base64}`);

const openAiPost = ({ request, thinking, maxTokens, format }: PostParts): ProviderPost => ({
  url: "https://api.openai.com/v1/responses",
  headers: bearer(request.credential.secret),
  body: {
    model: request.model,
    store: false,
    instructions: request.system,
    max_output_tokens: maxTokens,
    ...thinking,
    input: [
      {
        role: "user",
        content: [
          { type: "input_text", text: request.user },
          ...imageUrls(request).map((image_url) => ({ type: "input_image", image_url })),
        ],
      },
    ],
    ...(request.webSearch && { tools: [{ type: "web_search" }] }),
    ...(format && { text: { format: { type: "json_schema", ...format, strict: true } } }),
  },
});

const anthropicPost = ({ request, thinking, maxTokens, format }: PostParts): ProviderPost => {
  const { output_config: effort, ...rest } = thinking;
  const outputConfig = {
    ...(typeof effort === "object" && effort),
    ...(format && { format: { type: "json_schema", schema: format.schema } }),
  };
  return {
    url: "https://api.anthropic.com/v1/messages",
    headers: {
      "x-api-key": request.credential.secret,
      "anthropic-version": "2023-06-01",
      "anthropic-dangerous-direct-browser-access": "true",
    },
    body: {
      model: request.model,
      max_tokens: maxTokens,
      ...rest,
      system: [{ type: "text", text: request.system, cache_control: { type: "ephemeral" } }],
      messages: [
        {
          role: "user",
          content: [
            { type: "text", text: request.user },
            ...request.images.map(({ mimeType, base64 }) => ({
              type: "image",
              source: { type: "base64", media_type: mimeType, data: base64 },
            })),
          ],
        },
      ],
      ...(request.webSearch && {
        tools: [{ type: "web_search_20250305", name: "web_search", max_uses: 3 }],
      }),
      ...(Object.keys(outputConfig).length > 0 && { output_config: outputConfig }),
    },
  };
};

const geminiPost = ({ request, thinking, maxTokens, format }: PostParts): ProviderPost => ({
  url: `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(request.model)}:generateContent`,
  headers: { "x-goog-api-key": request.credential.secret },
  body: {
    systemInstruction: { parts: [{ text: request.system }] },
    contents: [
      {
        role: "user",
        parts: [
          { text: request.user },
          ...request.images.map(({ mimeType, base64 }) => ({
            inlineData: { mimeType, data: base64 },
          })),
        ],
      },
    ],
    generationConfig: {
      maxOutputTokens: maxTokens,
      ...thinking,
      ...(format && {
        responseMimeType: "application/json",
        responseJsonSchema: format.schema,
      }),
    },
    ...(request.webSearch && { tools: [{ google_search: {} }] }),
  },
});

const chatPost = ({ request, thinking, maxTokens, format }: PostParts): ProviderPost => {
  const { credential, model, system, user, webSearch } = request;
  const isOpenRouter = credential.provider === "openrouter";
  const urls = imageUrls(request);
  const baseUrl = isOpenRouter
    ? "https://openrouter.ai/api/v1"
    : credential.baseUrl?.replace(/\/$/, "");
  return {
    url: `${baseUrl}/chat/completions`,
    headers: bearer(credential.secret),
    body: {
      model,
      max_tokens: maxTokens,
      ...thinking,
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
      ...(webSearch && isOpenRouter && { plugins: [{ id: "web", max_results: 3 }] }),
      ...(format && {
        response_format: { type: "json_schema", json_schema: { ...format, strict: true } },
      }),
    },
  };
};

const BUILDERS = {
  openai: openAiPost,
  anthropic: anthropicPost,
  gemini: geminiPost,
  openrouter: chatPost,
  custom: chatPost,
} satisfies Record<CompletionRequest["credential"]["provider"], (parts: PostParts) => ProviderPost>;

const build = (request: CompletionRequest, thinking: PostParts["thinking"]): ProviderPost =>
  BUILDERS[request.credential.provider]({
    request,
    thinking,
    maxTokens: outputCap(request),
    format: usesStructuredOutput(request) ? request.output : null,
  });

export const buildPost = (request: CompletionRequest): ProviderPost =>
  build(request, thinkingControl(request).fields);

/** For a model that refuses the thinking control. The output cap still limits its thoughts. */
export const buildPostWithoutThinkingControl = (request: CompletionRequest): ProviderPost =>
  build(request, {});
