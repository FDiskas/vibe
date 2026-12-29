import { z } from "zod";
import { PAIRING_MAX_CIPHERTEXT_CHARS } from "./limits";

export const publicConfigSchema = z.object({
  relayUrl: z.string().nullable(),
  buildId: z.string(),
});
export type PublicConfig = z.infer<typeof publicConfigSchema>;

export const pairingEnvelopeSchema = z.object({
  id: z.string().regex(/^[\w-]{22,64}$/),
  ciphertext: z.string().min(1).max(PAIRING_MAX_CIPHERTEXT_CHARS),
});
