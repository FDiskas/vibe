import { createByteCounter, storeFile } from "./store-file";

/** Transformers.js probes the first byte to determine size. Never cache that byte as a file. */
export function modelFetch(
  id: string,
  cache: Cache,
  install: boolean,
  progress: (loaded: number) => void,
) {
  const counter = createByteCounter(progress);
  return async (url: string | URL, init?: RequestInit) => {
    const key = String(url);
    if (!key.startsWith("https://huggingface.co/" + id + "/"))
      throw new Error("Unexpected model URL");
    const cached = await cache.match(key);
    if (cached) {
      counter.add(Number(cached.headers.get("content-length") ?? 0));
      return cached;
    }
    if (!install) return new Response(null, { status: 404 });
    const response = await fetch(key, init);
    if (init?.method === "HEAD" || new Headers(init?.headers).has("range")) return response;
    return storeFile(cache, key, { response, counter });
  };
}
