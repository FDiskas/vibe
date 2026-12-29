/**
 * The provider libraries for the service worker, as a script of their own. The worker
 * file itself stays small, because every open app downloads it again to find an update.
 */
import { askProvider } from "../ask-provider";
import type { ProviderScope } from "./provider-scope";

(globalThis as ProviderScope).askProvider = askProvider;
