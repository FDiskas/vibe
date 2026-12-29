/// <reference lib="webworker" />
import { RPC_PATH } from "@/shared/api-paths";

declare const self: ServiceWorkerGlobalScope;
/** Replaced by the build with the files of this deployment. */
declare const __BUILD_ID__: string;
declare const __PRECACHE__: string[];

const CACHE_NAME = `vibe-${__BUILD_ID__}`;
const APP_SHELL = "/index.html";

const precache = async (): Promise<void> => {
  const cache = await caches.open(CACHE_NAME);
  await cache.addAll(__PRECACHE__.map((url) => new Request(url, { cache: "reload" })));
  await self.skipWaiting();
};

const activate = async (): Promise<void> => {
  const names = await caches.keys();
  await Promise.all(names.filter((name) => name !== CACHE_NAME).map((name) => caches.delete(name)));
  await self.clients.claim();
};

const respond = async (request: Request): Promise<Response> => {
  const cache = await caches.open(CACHE_NAME);
  const cached = await cache.match(request.mode === "navigate" ? APP_SHELL : request);
  return cached ?? fetch(request);
};

self.addEventListener("install", (event) => event.waitUntil(precache()));
self.addEventListener("activate", (event) => event.waitUntil(activate()));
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
