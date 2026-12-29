import { ProviderError } from "./provider-error";

interface JsonRequest {
  readonly url: string;
  readonly headers: Record<string, string>;
}

const errorMessage = (payload: unknown, fallback: string): string => {
  if (typeof payload !== "object" || payload === null || !("error" in payload)) return fallback;
  const { error } = payload;
  if (typeof error === "string") return error;
  if (typeof error === "object" && error !== null && "message" in error)
    return String(error.message);
  return fallback;
};

const parseJson = (text: string): unknown => {
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
};

/** Redirects are refused so that a custom endpoint cannot forward a request to a private host. */
export const requestJson = async ({ url, headers }: JsonRequest): Promise<unknown> => {
  const response = await fetch(url, {
    headers: { accept: "application/json", ...headers },
    redirect: "error",
  });
  const text = await response.text();
  const payload = parseJson(text);
  if (!response.ok) {
    const fallback = text.trim() || response.statusText;
    throw new ProviderError(
      `HTTP ${response.status}`,
      errorMessage(payload, fallback),
      response.status,
    );
  }
  if (payload === null)
    throw new ProviderError("InvalidResponse", "The provider did not return JSON.");
  return payload;
};
