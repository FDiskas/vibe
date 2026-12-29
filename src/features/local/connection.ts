import type { FailureStage } from "./worker-messages";

/** The connection broke. A next attempt continues after the bytes that are already stored. */
export class ConnectionError extends Error {
  override readonly name = "ConnectionError";
}

const TOO_MANY_REQUESTS = 429;
const REQUEST_TIMEOUT = 408;
const FIRST_SERVER_ERROR = 500;

const isTemporary = (status: number): boolean =>
  status >= FIRST_SERVER_ERROR || status === TOO_MANY_REQUESTS || status === REQUEST_TIMEOUT;

export const fetchFromHub = async (url: string, init?: RequestInit): Promise<Response> => {
  const response = await fetch(url, init).catch((cause: unknown) => {
    throw new ConnectionError("Nepavyko pasiekti „Hugging Face“.", { cause });
  });
  if (isTemporary(response.status))
    throw new ConnectionError(`„Hugging Face“ laikinai neatsako (HTTP ${response.status}).`);
  return response;
};

/** A library can wrap the error of a request, so the causes count too. */
export const stageOfDownloadError = (error: unknown): FailureStage => {
  for (let cause = error; cause instanceof Error; cause = cause.cause) {
    if (cause instanceof ConnectionError) return "network";
    if (cause.name === "QuotaExceededError") return "storage";
  }
  return "download";
};
