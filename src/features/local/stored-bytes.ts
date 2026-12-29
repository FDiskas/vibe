import { modelCache } from "./local-model";
import { sizeOf } from "./store-file";
import { listWebllmFiles } from "./webllm-files";

const sumSizes = async (cache: Cache, files: ReadonlyArray<Request>): Promise<number> => {
  let bytes = 0;
  for (const file of files) {
    const stored = await cache.match(file);
    if (stored) bytes += sizeOf(stored);
  }
  return bytes;
};

export const measureCache = async (cache: Cache): Promise<number> =>
  sumSizes(cache, await cache.keys());

/** What a model takes on this device, also when its download did not end. */
export const measureModel = async (id: string): Promise<number> => {
  let bytes = await measureCache(await caches.open(modelCache(id)));
  for (const { cache, files } of await listWebllmFiles(id)) bytes += await sumSizes(cache, files);
  return bytes;
};
