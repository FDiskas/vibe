import { sanitizeSecrets } from "@/shared/sanitize";

export class ProviderError extends Error {
  rawResponse?: string;
  readonly status: number | null;

  constructor(name: string, message: string, status: number | null = null) {
    super(message);
    this.name = name;
    this.status = status;
  }
}

const MAX_ERROR_CHARS = 2000;

const describeCause = (error: Error): string => {
  const cause = error.cause instanceof Error ? ` (${error.cause.message})` : "";
  return `${error.message}${cause}`;
};

/** Keeps the real cause of a failed AI call, but never the key. */
export const toProviderError = (error: unknown, secret: string): ProviderError => {
  const known = error instanceof Error ? error : new Error(String(error));
  const status = "status" in known && typeof known.status === "number" ? known.status : null;
  const message = sanitizeSecrets(describeCause(known), [secret]).slice(0, MAX_ERROR_CHARS);
  return new ProviderError(known.name, message, status);
};
