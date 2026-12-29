import { ProviderError } from "./provider-error";

interface JsonRequest {
  readonly onBody?: ((body: string) => void) | undefined;
  readonly body?: object;
  readonly signal?: AbortSignal | undefined;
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

/** Redirects are refused so that an endpoint cannot forward the key to another host. */
export const requestJson = async ({
  onBody,
  url,
  headers,
  body,
  signal,
}: JsonRequest): Promise<unknown> => {
  const response = await fetch(url, {
    signal: signal ?? null,
    ...(body && { method: "POST", body: JSON.stringify(body) }),
    headers: {
      ...(body && { "content-type": "application/json" }),
      accept: "application/json",
      ...headers,
    },
    redirect: "error",
  });
  const text = await response.text();
  onBody?.(text);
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
