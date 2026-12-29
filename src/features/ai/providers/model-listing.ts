import { z } from "zod";
import { fetchCatalog } from "@/features/openrouter/catalog";
import { defaultCapabilities, type ProviderId } from "@/shared/providers";
import type { AiCredential, ModelListing } from "../ai-request";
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
const OPENAI_CHAT_MODEL = /^(?:gpt-|o\d)/;

const toListing = (provider: ProviderId, id: string, label = id): ModelListing => ({
  id,
  label,
  capabilities: defaultCapabilities(provider, id),
});

const bearer = (secret: string): Record<string, string> =>
  secret ? { authorization: `Bearer ${secret}` } : {};

const listers: Record<ProviderId, (credential: AiCredential) => Promise<ModelListing[]>> = {
  openai: async ({ secret }) => {
    const payload = await requestJson({
      url: "https://api.openai.com/v1/models",
      headers: bearer(secret),
    });
    return idListSchema
      .parse(payload)
      .data.filter(({ id }) => OPENAI_CHAT_MODEL.test(id))
      .map(({ id }) => toListing("openai", id))
      .toSorted((a, b) => b.id.localeCompare(a.id));
  },
  anthropic: async ({ secret }) => {
    const payload = await requestJson({
      url: `https://api.anthropic.com/v1/models?limit=${PAGE_SIZE}`,
      headers: {
        "x-api-key": secret,
        "anthropic-version": ANTHROPIC_VERSION,
        "anthropic-dangerous-direct-browser-access": "true",
      },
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
  openrouter: async () =>
    (await fetchCatalog()).map(({ id, name, capabilities }) => ({ id, label: name, capabilities })),
  custom: async ({ secret, baseUrl }) => {
    const payload = await requestJson({
      url: `${baseUrl?.replace(/\/+$/, "")}/models`,
      headers: bearer(secret),
    });
    return idListSchema.parse(payload).data.map(({ id }) => toListing("custom", id));
  },
};

export const listModels = (credential: AiCredential): Promise<ModelListing[]> =>
  listers[credential.provider](credential);
