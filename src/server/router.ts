import { os } from "@orpc/server";
import { z } from "zod";
import { pairingEnvelopeSchema, publicConfigSchema } from "@/shared/api-contract";
import type { ServerConfig } from "./config";
import type { PairingStore } from "./pairing-store";

export interface ServerContext {
  readonly config: ServerConfig;
  readonly buildId: string;
  readonly pairings: PairingStore;
}

const base = os.$context<ServerContext>();

/** AI requests are not here on purpose: they go from the browser straight to the provider. */
export const router = {
  health: base.output(z.object({ status: z.literal("ok") })).handler(() => ({ status: "ok" })),

  config: base.output(publicConfigSchema).handler(({ context: { config, buildId } }) => ({
    relayUrl: config.relayUrl,
    buildId,
  })),

  pairing: {
    create: base
      .input(pairingEnvelopeSchema)
      .output(z.object({ accepted: z.boolean() }))
      .handler(({ input, context }) => ({
        accepted: context.pairings.put(input.id, input.ciphertext),
      })),
    claim: base
      .input(pairingEnvelopeSchema.pick({ id: true }))
      .output(z.object({ ciphertext: z.string().nullable() }))
      .handler(({ input, context }) => ({
        ciphertext: context.pairings.take(input.id),
      })),
  },
};

export type AppRouter = typeof router;
