import type { ServerConfig } from "./config";

/** AI requests go to the provider that the user picks, or to a program on the user's own computer. */
const AI_SOURCES = "https: http://localhost:* http://127.0.0.1:*";

/**
 * Caches keep the sync worker together with this policy, also after the relay address changes.
 * The policy therefore allows every secure relay and names only a relay without encryption.
 */
const getRelaySources = (relayUrl: string | null): string =>
  relayUrl?.startsWith("ws://") ? `wss: ${new URL(relayUrl).origin}` : "wss:";

/** API keys live in the browser database, so the page may run only its own code. */
export const createSecurityHeaders = ({ relayUrl }: ServerConfig): Record<string, string> => ({
  "content-security-policy": [
    "default-src 'self'",
    "script-src 'self' 'wasm-unsafe-eval'",
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' blob: data:",
    "font-src 'self' data:",
    `connect-src 'self' ${AI_SOURCES} ${getRelaySources(relayUrl)}`,
    "worker-src 'self'",
    "object-src 'none'",
    "base-uri 'none'",
    "form-action 'none'",
    "frame-ancestors 'none'",
  ].join("; "),
  "x-content-type-options": "nosniff",
  "referrer-policy": "no-referrer",
});

export const withHeaders = (response: Response, headers: Record<string, string>): Response => {
  for (const [name, value] of Object.entries(headers)) response.headers.set(name, value);
  return response;
};
