import type { ProviderErrorData } from "@/shared/provider-error";
import { sanitizeSecrets } from "@/shared/sanitize";

export class ProviderError extends Error {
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

export const toProviderErrorData = (
  error: unknown,
  secrets: ReadonlyArray<string>,
): ProviderErrorData => {
  const known = error instanceof Error ? error : new Error(String(error));
  const status = "status" in known && typeof known.status === "number" ? known.status : null;
  return {
    name: known.name,
    message: sanitizeSecrets(describeCause(known), secrets).slice(0, MAX_ERROR_CHARS),
    status,
  };
};
