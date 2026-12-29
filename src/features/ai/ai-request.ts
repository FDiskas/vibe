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
  readonly attachmentId: string;
  readonly byteSize: number;
  readonly sha256: string;
  readonly mimeType: string;
  readonly base64: string;
}

export interface CompletionRequest {
  readonly credential: AiCredential;
  readonly model: string;
  readonly capabilities: ModelCapabilities;
  /** The cap of the visible answer. Each provider adapter adds the room for thoughts. */
  readonly maxTokens: number;
  /** Thought tokens that the model may spend, or 0 for as few as the model allows. */
  readonly thinkingBudget: number;
  readonly system: string;
  readonly user: string;
  readonly images: ReadonlyArray<AiImage>;
  readonly webSearch: boolean;
  readonly output: { readonly name: string; readonly schema: Record<string, unknown> } | null;
}

/** Says if the provider enforces the answer schema. Then no other part of the request repeats it. */
export const usesStructuredOutput = ({
  output,
  capabilities,
}: Pick<CompletionRequest, "output" | "capabilities">): boolean =>
  output !== null && capabilities.structuredOutput;

export interface ModelListing {
  readonly id: string;
  readonly label: string;
  readonly capabilities: ModelCapabilities;
}
