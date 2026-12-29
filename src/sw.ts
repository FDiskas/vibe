/// <reference lib="webworker" />
import { answerAiMessage, type AiMessage } from "@/features/ai/background/ai-messages";
import { createAiWorker, type AskProvider } from "@/features/ai/background/ai-worker";
import type { ProviderScope } from "@/features/ai/background/provider-scope";
import {
  removeExpiredRecords,
  RUN_RECORD_CACHE,
  runRecordStore,
} from "@/features/ai/background/run-record-store";
import { RPC_PATH } from "@/shared/api-paths";

declare const self: ServiceWorkerGlobalScope & ProviderScope;
/** Replaced by the build with the files of this deployment. */
declare const __BUILD_ID__: string;
declare const __PRECACHE__: string[];
declare const __PROVIDER_SCRIPT__: string;

const CACHE_NAME = `vibe-${__BUILD_ID__}`;
const APP_SHELL = "/index.html";

/** Only a script that was loaded during the installation can be loaded again later. */
const loadProviders = (): AskProvider => {
  if (!self.askProvider) importScripts(__PROVIDER_SCRIPT__);
  if (!self.askProvider) throw new Error("The provider script did not load.");
  return self.askProvider;
};

const aiWorker = createAiWorker(
  async (request, signal) => loadProviders()(request, signal),
  runRecordStore,
);

const precache = async (): Promise<void> => {
  const cache = await caches.open(CACHE_NAME);
  await cache.addAll(__PRECACHE__.map((url) => new Request(url, { cache: "reload" })));
  await self.skipWaiting();
};

const isOld = (cacheName: string): boolean =>
  cacheName.startsWith("vibe-") && cacheName !== CACHE_NAME && cacheName !== RUN_RECORD_CACHE;

const activate = async (): Promise<void> => {
  const names = await caches.keys();
  await Promise.all(names.filter(isOld).map((name) => caches.delete(name)));
  await removeExpiredRecords();
  await self.clients.claim();
};

const respond = async (request: Request): Promise<Response> => {
  const cache = await caches.open(CACHE_NAME);
  const cached = await cache.match(request.mode === "navigate" ? APP_SHELL : request);
  if (cached) return cached;
  const response = await fetch(request);
  if (response.ok && new URL(request.url).pathname.startsWith("/inference/"))
    await cache.put(request, response.clone());
  return response;
};

self.addEventListener("install", (event) => {
  loadProviders();
  event.waitUntil(precache());
});
self.addEventListener("activate", (event) => event.waitUntil(activate()));
self.addEventListener("message", (event) => {
  const [port] = event.ports;
  const message = event.data as AiMessage;
  // The worker stays alive until the answer is stored, also when the page is gone.
  event.waitUntil(answerAiMessage(aiWorker, message).then((reply) => port?.postMessage(reply)));
});
self.addEventListener("fetch", (event) => {
  const { request } = event;
  const { origin, pathname } = new URL(request.url);
  const isAppFile =
    request.method === "GET" &&
    origin === self.location.origin &&
    !pathname.startsWith(RPC_PATH) &&
    pathname !== "/health";
  if (isAppFile) event.respondWith(respond(request));
});
