import { z } from "zod";
import { capabilitiesSchema } from "@/features/ai/ai-request";
import { requestJson } from "@/features/ai/providers/http";
import { tokenPriceSchema } from "@/features/costs/price-snapshot";
import { pricingSchema, toTokenPrice } from "./token-price";

export const API_URL = "https://openrouter.ai/api/v1";
const CHAT_PATH = "/api/v1/chat/completions";

const modelSchema = z.object({
  id: z.string(),
  name: z.string(),
  context_length: z.number().nullish(),
  architecture: z.object({
    input_modalities: z.array(z.string()),
    output_modalities: z.array(z.string()),
  }),
  pricing: pricingSchema,
  per_request_limits: z.record(z.string(), z.union([z.string(), z.number()])).nullish(),
  supported_parameters: z.array(z.string()).nullish(),
  /** The calls that the model takes. A ":batch" model takes no chat. */
  endpoints: z.array(z.string()).nullish(),
});
type ListedModel = z.infer<typeof modelSchema>;

/** The part of a catalog entry that the app keeps. The whole catalog takes about 1 MB. */
export const catalogModelSchema = z.object({
  id: z.string(),
  name: z.string(),
  contextLength: z.number().nullable(),
  /** Null when the price depends on the request. */
  price: tokenPriceSchema.nullable(),
  /** Limits of one request, by their names in the catalog. */
  limits: z.record(z.string(), z.union([z.string(), z.number()])).nullable(),
  capabilities: capabilitiesSchema,
});
export type CatalogModel = z.infer<typeof catalogModelSchema>;
export const catalogSchema = z.array(catalogModelSchema);

const answersInText = ({ architecture, endpoints }: ListedModel): boolean =>
  architecture.output_modalities.every((kind) => kind === "text") &&
  (endpoints?.includes(CHAT_PATH) ?? true);

const toCatalogModel = (model: ListedModel): CatalogModel => ({
  id: model.id,
  name: model.name,
  contextLength: model.context_length ?? null,
  price: toTokenPrice(model.pricing),
  limits: model.per_request_limits ?? null,
  capabilities: {
    webSearch: model.supported_parameters?.includes("tools") ?? false,
    structuredOutput: model.supported_parameters?.includes("structured_outputs") ?? false,
    vision: model.architecture.input_modalities.includes("image"),
  },
});

/** One entry in an unknown shape must not take the other models away. */
export const parseCatalog = (payload: unknown): CatalogModel[] => {
  const models = z
    .object({ data: z.array(z.unknown()).min(1) })
    .parse(payload)
    .data.flatMap((entry) => modelSchema.safeParse(entry).data ?? []);
  if (models.length === 0) throw new Error("The OpenRouter catalog has an unknown format.");
  return models.filter(answersInText).map(toCatalogModel);
};

/** The catalog is public, so the key stays out of the request. */
export const fetchCatalog = async (): Promise<CatalogModel[]> =>
  parseCatalog(await requestJson({ url: `${API_URL}/models`, headers: {} }));
