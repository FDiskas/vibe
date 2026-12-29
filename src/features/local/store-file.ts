const PROGRESS_STEP_BYTES = 512 * 1024;

/** Counts the bytes of all files of one download. */
export const createByteCounter = (onProgress: (loadedBytes: number) => void) => {
  let loaded = 0;
  let reported = 0;
  const report = (): void => {
    reported = loaded;
    onProgress(loaded);
  };
  return {
    add: (bytes: number): void => {
      loaded += bytes;
      if (loaded - reported >= PROGRESS_STEP_BYTES) report();
    },
    finish: report,
  };
};

export type ByteCounter = ReturnType<typeof createByteCounter>;

/** Writes a file to the cache while it arrives, because it can be larger than the free memory. */
export const storeFile = async (
  cache: Cache,
  key: string,
  { response, counter }: { readonly response: Response; readonly counter: ByteCounter },
): Promise<Response> => {
  if (response.status === 206)
    throw new Error("Gauta tik dalis modelio failo. Bandykite dar kartą.");
  if (!response.ok || !response.body) return response;
  const stream = response.body.pipeThrough(
    new TransformStream<Uint8Array, Uint8Array>({
      transform(chunk, controller) {
        counter.add(chunk.byteLength);
        controller.enqueue(chunk);
      },
      flush: counter.finish,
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
