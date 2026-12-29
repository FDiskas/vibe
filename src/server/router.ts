import { ORPCError, os } from "@orpc/server";
import { timingSafeEqual } from "node:crypto";
import { z } from "zod";
import {
  clientStatusSchema,
  completionRequestSchema,
  completionResultSchema,
  credentialSchema,
  modelListingSchema,
  pairingEnvelopeSchema,
  publicConfigSchema,
  type AiCredential,
} from "@/shared/ai-contract";
import { providerErrorSchema } from "@/shared/provider-error";
import { CLIENT_PROVIDER_IDS, isClientProvider } from "@/shared/providers";
import { completeWithApi } from "./ai/api-completion";
import { completeWithClient, readClientStatus } from "./ai/client-completion";
import { assertAllowedEndpoint } from "./ai/endpoint-guard";
import { listModels } from "./ai/model-listing";
import { ProviderError, toProviderErrorData } from "./ai/provider-error";
import type { ServerConfig } from "./config";
import type { PairingStore } from "./pairing-store";

export interface ServerContext {
  readonly config: ServerConfig;
  readonly buildId: string;
  readonly pairings: PairingStore;
  readonly accessToken: string | null;
}

const base = os.$context<ServerContext>().errors({
  UNAUTHORIZED: {},
  PROVIDER_FAILED: { status: 502, data: providerErrorSchema },
});

const digest = (value: string) => new Bun.CryptoHasher("sha256").update(value).digest();

const tokensMatch = (expected: string, received: string | null): boolean => {
  if (received === null) return false;
  return timingSafeEqual(digest(expected), digest(received));
};

const requireAccess = base.middleware(({ context, next, errors }) => {
  const expected = context.config.accessToken;
  if (expected !== null && !tokensMatch(expected, context.accessToken)) throw errors.UNAUTHORIZED();
  return next();
});

/** A subscription belongs to one person, so an open server must not offer it to visitors. */
const clientsAllowed = ({ config }: ServerContext): boolean => config.accessToken !== null;

const assertCredentialAllowed = async (
  { provider, baseUrl }: AiCredential,
  context: ServerContext,
): Promise<void> => {
  if (isClientProvider(provider) && !clientsAllowed(context)) {
    throw new ProviderError(
      "ClientDisabled",
      "Set APP_ACCESS_TOKEN on the server to use an AI client subscription.",
    );
  }
  if (provider === "custom") {
    await assertAllowedEndpoint(baseUrl, context.config.allowPrivateAiEndpoints);
  }
};

/** Turns any provider problem into a typed error that keeps the real cause without secrets. */
const reportProviderErrors = async <T>(secret: string, task: () => Promise<T>): Promise<T> => {
  try {
    return await task();
  } catch (error) {
    throw new ORPCError("PROVIDER_FAILED", {
      defined: true,
      status: 502,
      data: toProviderErrorData(error, [secret]),
    });
  }
};

export const router = {
  health: base.output(z.object({ status: z.literal("ok") })).handler(() => ({ status: "ok" })),

  config: base.output(publicConfigSchema).handler(({ context: { config, buildId } }) => ({
    relayUrl: config.relayUrl,
    accessTokenRequired: config.accessToken !== null,
    buildId,
  })),

  pairing: {
    create: base
      .use(requireAccess)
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

  ai: {
    complete: base
      .use(requireAccess)
      .input(completionRequestSchema)
      .output(completionResultSchema)
      .handler(({ input, context, signal }) =>
        reportProviderErrors(input.credential.secret, async () => {
          await assertCredentialAllowed(input.credential, context);
          const { provider } = input.credential;
          const text = isClientProvider(provider)
            ? await completeWithClient(provider, input, signal)
            : await completeWithApi(provider, input, signal);
          return { text };
        }),
      ),
    listModels: base
      .use(requireAccess)
      .input(credentialSchema)
      .output(z.array(modelListingSchema))
      .handler(({ input, context }) =>
        reportProviderErrors(input.secret, async () => {
          await assertCredentialAllowed(input, context);
          return listModels(input);
        }),
      ),
    clientStatus: base
      .use(requireAccess)
      .output(z.array(clientStatusSchema))
      .handler(({ context }) =>
        Promise.all(
          CLIENT_PROVIDER_IDS.map(async (provider) =>
            clientsAllowed(context)
              ? await readClientStatus(provider)
              : { provider, state: "disabled" as const },
          ),
        ),
      ),
  },
};

export type AppRouter = typeof router;
