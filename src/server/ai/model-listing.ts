import { z } from "zod";
import type { AiCredential, ModelListing } from "@/shared/ai-contract";
import { defaultCapabilities, isClientProvider, type KeyProviderId } from "@/shared/providers";
import { listClientModels } from "./client-completion";
import { requestJson } from "./http";

const ANTHROPIC_VERSION = "2023-06-01";
const PAGE_SIZE = 1000;

const idListSchema = z.object({ data: z.array(z.object({ id: z.string() })) });
const anthropicSchema = z.object({
  data: z.array(z.object({ id: z.string(), display_name: z.string() })),
});
const geminiSchema = z.object({
  models: z.array(
    z.object({
      name: z.string(),
      displayName: z.string().nullish(),
      supportedGenerationMethods: z.array(z.string()).nullish(),
    }),
  ),
});
const openRouterSchema = z.object({
  data: z.array(
    z.object({
      id: z.string(),
      name: z.string(),
      architecture: z.object({
        input_modalities: z.array(z.string()),
        output_modalities: z.array(z.string()),
      }),
      supported_parameters: z.array(z.string()).nullish(),
    }),
  ),
});

const OPENAI_CHAT_MODEL = /^(?:gpt-|o\d)/;
const OPENAI_OTHER_MODEL = /audio|realtime|image|tts|transcribe|instruct|search|embedding/;

const toListing = (provider: KeyProviderId, id: string, label = id): ModelListing => ({
  id,
  label,
  capabilities: defaultCapabilities(provider, id),
});

const bearer = (secret: string): Record<string, string> =>
  secret ? { authorization: `Bearer ${secret}` } : {};

const listers: Record<KeyProviderId, (credential: AiCredential) => Promise<ModelListing[]>> = {
  openai: async ({ secret }) => {
    const payload = await requestJson({
      url: "https://api.openai.com/v1/models",
      headers: bearer(secret),
    });
    return idListSchema
      .parse(payload)
      .data.filter(({ id }) => OPENAI_CHAT_MODEL.test(id) && !OPENAI_OTHER_MODEL.test(id))
      .map(({ id }) => toListing("openai", id))
      .toSorted((a, b) => b.id.localeCompare(a.id));
  },
  anthropic: async ({ secret }) => {
    const payload = await requestJson({
      url: `https://api.anthropic.com/v1/models?limit=${PAGE_SIZE}`,
      headers: { "x-api-key": secret, "anthropic-version": ANTHROPIC_VERSION },
    });
    return anthropicSchema
      .parse(payload)
      .data.map((model) => toListing("anthropic", model.id, model.display_name));
  },
  gemini: async ({ secret }) => {
    const payload = await requestJson({
      url: `https://generativelanguage.googleapis.com/v1beta/models?pageSize=${PAGE_SIZE}`,
      headers: { "x-goog-api-key": secret },
    });
    return geminiSchema
      .parse(payload)
      .models.filter((model) => model.supportedGenerationMethods?.includes("generateContent"))
      .map((model) =>
        toListing("gemini", model.name.replace(/^models\//, ""), model.displayName ?? model.name),
      );
  },
  openrouter: async ({ secret }) => {
    const payload = await requestJson({
      url: "https://openrouter.ai/api/v1/models",
      headers: bearer(secret),
    });
    return openRouterSchema
      .parse(payload)
      .data.filter((model) => model.architecture.output_modalities.includes("text"))
      .map((model) => ({
        id: model.id,
        label: model.name,
        capabilities: {
          webSearch: model.supported_parameters?.includes("tools") ?? false,
          structuredOutput: model.supported_parameters?.includes("structured_outputs") ?? false,
          vision: model.architecture.input_modalities.includes("image"),
        },
      }));
  },
  custom: async ({ secret, baseUrl }) => {
    const payload = await requestJson({
      url: `${baseUrl?.replace(/\/+$/, "")}/models`,
      headers: bearer(secret),
    });
    return idListSchema.parse(payload).data.map(({ id }) => toListing("custom", id));
  },
};

export const listModels = async (credential: AiCredential): Promise<ModelListing[]> => {
  const { provider } = credential;
  return isClientProvider(provider) ? listClientModels(provider) : listers[provider](credential);
};
