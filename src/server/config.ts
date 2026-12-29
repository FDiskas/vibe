import { z } from "zod";

const optionalText = z
  .string()
  .optional()
  .transform((value) => value?.trim() || null);

const toWebSocketUrl = (value: string | null, context: z.RefinementCtx): string | null => {
  if (value === null) return null;
  const url = value.replace(/^http/i, "ws");
  if (/^wss?:\/\//i.test(url) && URL.canParse(url)) return new URL(url).href;
  context.addIssue({
    code: "custom",
    message: "must be a ws://, wss://, http:// or https:// URL",
  });
  return z.NEVER;
};

const environmentSchema = z.object({
  PORT: z.coerce.number().int().min(0).max(65_535).default(3000),
  EVOLU_RELAY_URL: optionalText.transform(toWebSocketUrl),
  APP_ACCESS_TOKEN: optionalText,
  ALLOW_PRIVATE_AI_ENDPOINTS: z.stringbool().default(false),
});

export interface ServerConfig {
  readonly port: number;
  readonly relayUrl: string | null;
  readonly accessToken: string | null;
  readonly allowPrivateAiEndpoints: boolean;
}

export const loadConfig = (environment: Record<string, string | undefined>): ServerConfig => {
  const parsed = environmentSchema.safeParse(environment);
  if (!parsed.success) {
    throw new Error(`Invalid environment:\n${z.prettifyError(parsed.error)}`);
  }
  return {
    port: parsed.data.PORT,
    relayUrl: parsed.data.EVOLU_RELAY_URL,
    accessToken: parsed.data.APP_ACCESS_TOKEN,
    allowPrivateAiEndpoints: parsed.data.ALLOW_PRIVATE_AI_ENDPOINTS,
  };
};
