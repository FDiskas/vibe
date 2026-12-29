import { z } from "zod";
import type { ModelCapabilities, ProviderId } from "@/shared/providers";

export const capabilitiesSchema = z.object({
  webSearch: z.boolean(),
  structuredOutput: z.boolean(),
  vision: z.boolean(),
});

export interface AiCredential {
  readonly provider: ProviderId;
  readonly secret: string;
  readonly baseUrl: string | null;
}

export interface AiImage {
  readonly mimeType: string;
  readonly base64: string;
}

export interface CompletionRequest {
  readonly credential: AiCredential;
  readonly model: string;
  readonly capabilities: ModelCapabilities;
  readonly system: string;
  readonly user: string;
  readonly images: ReadonlyArray<AiImage>;
  readonly webSearch: boolean;
  readonly output: { readonly name: string; readonly schema: Record<string, unknown> } | null;
}

export interface ModelListing {
  readonly id: string;
  readonly label: string;
  readonly capabilities: ModelCapabilities;
}
