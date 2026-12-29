import { fetchFromHub } from "./connection";
import { downloadFile, openStoredFile } from "./file-parts";
import { createByteCounter, sizeOf } from "./store-file";
import type { TransferProgress } from "./worker-messages";

const isProbe = (init?: RequestInit): boolean =>
  init?.method === "HEAD" || new Headers(init?.headers).has("range");

/** Transformers.js probes the first byte to determine size. Never cache that byte as a file. */
export function modelFetch(
  id: string,
  cache: Cache,
  install: boolean,
  onProgress: (progress: TransferProgress) => void,
) {
  const counter = createByteCounter(onProgress);
  return async (url: string | URL, init?: RequestInit) => {
    const key = String(url);
    if (!key.startsWith("https://huggingface.co/" + id + "/"))
      throw new Error("Unexpected model URL");
    const stored = await openStoredFile(cache, key);
    if (stored) {
      counter.countStored(key, sizeOf(stored));
      return stored;
    }
    if (!install) return new Response(null, { status: 404 });
    return isProbe(init) ? fetchFromHub(key, init) : downloadFile({ cache, key, counter }, init);
  };
}
