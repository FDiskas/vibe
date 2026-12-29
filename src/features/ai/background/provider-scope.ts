import type { AskProvider } from "./ai-worker";

/** Where the provider script leaves its function for the service worker. */
export interface ProviderScope {
  askProvider?: AskProvider;
}
