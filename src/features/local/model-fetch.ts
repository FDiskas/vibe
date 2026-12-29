/** Transformers.js probes the first byte to determine size. Never cache that byte as a file. */
export function modelFetch(
  id: string,
  cache: Cache,
  install: boolean,
  progress: (loaded: number) => void,
) {
  let loaded = 0;
  let last = 0;
  return async (url: string | URL, init?: RequestInit) => {
    const key = String(url);
    if (!key.startsWith("https://huggingface.co/" + id + "/"))
      throw new Error("Unexpected model URL");
    const cached = await cache.match(key);
    if (cached) return cached;
    if (!install) return new Response(null, { status: 404 });
    const response = await fetch(key, init);
    if (init?.method === "HEAD" || new Headers(init?.headers).has("range")) return response;
    if (response.status === 206)
      throw new Error("Gauta tik dalis modelio failo. Bandykite dar kartą.");
    if (!response.ok || !response.body) return response;
    const stream = response.body.pipeThrough(
      new TransformStream<Uint8Array, Uint8Array>({
        transform(chunk, controller) {
          loaded += chunk.byteLength;
          if (loaded - last >= 512 * 1024) {
            progress(loaded);
            last = loaded;
          }
          controller.enqueue(chunk);
        },
        flush() {
          progress(loaded);
        },
      }),
    );
    const headers = new Headers();
    const length = response.headers.get("content-length");
    if (length && !response.headers.has("content-encoding")) headers.set("content-length", length);
    await cache.put(key, new Response(stream, { headers }));
    const stored = await cache.match(key);
    if (!stored) throw new Error("Nepavyko išsaugoti modelio failo.");
    return stored;
  };
}
