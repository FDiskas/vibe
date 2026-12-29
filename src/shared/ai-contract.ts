import { z } from "zod";
import { PAIRING_MAX_CIPHERTEXT_CHARS } from "./limits";
import { CLIENT_PROVIDER_IDS, PROVIDER_IDS } from "./providers";

export const capabilitiesSchema = z.object({
  webSearch: z.boolean(),
  structuredOutput: z.boolean(),
  vision: z.boolean(),
});

export const credentialSchema = z.object({
  provider: z.enum(PROVIDER_IDS),
  secret: z.string(),
  baseUrl: z.string().nullable(),
});
export type AiCredential = z.infer<typeof credentialSchema>;

export const imageSchema = z.object({
  mimeType: z.string(),
  base64: z.string(),
});
export type AiImage = z.infer<typeof imageSchema>;

export const completionRequestSchema = z.object({
  credential: credentialSchema,
  /** Empty for an AI client that picks its own default model. */
  model: z.string(),
  capabilities: capabilitiesSchema,
  system: z.string(),
  user: z.string(),
  images: z.array(imageSchema),
  webSearch: z.boolean(),
  output: z.object({ name: z.string(), schema: z.record(z.string(), z.unknown()) }).nullable(),
});
export type CompletionRequest = z.infer<typeof completionRequestSchema>;
export type OutputFormat = NonNullable<CompletionRequest["output"]>;

export const completionResultSchema = z.object({
  text: z.string(),
});
export type CompletionResult = z.infer<typeof completionResultSchema>;

export const modelListingSchema = z.object({
  id: z.string(),
  label: z.string(),
  capabilities: capabilitiesSchema,
});
export type ModelListing = z.infer<typeof modelListingSchema>;

export const publicConfigSchema = z.object({
  relayUrl: z.string().nullable(),
  accessTokenRequired: z.boolean(),
  buildId: z.string(),
});
export type PublicConfig = z.infer<typeof publicConfigSchema>;

export const pairingEnvelopeSchema = z.object({
  id: z.string().regex(/^[\w-]{22,64}$/),
  ciphertext: z.string().min(1).max(PAIRING_MAX_CIPHERTEXT_CHARS),
});

export const clientStatusSchema = z.object({
  provider: z.enum(CLIENT_PROVIDER_IDS),
  state: z.enum(["ready", "signed-out", "not-installed", "disabled"]),
});
export type ClientStatus = z.infer<typeof clientStatusSchema>;
