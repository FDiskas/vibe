/** Hashes of the compiled libraries that the pinned version of WebLLM loads. */
export const WEBLLM_LIBRARY_HASHES: Readonly<Record<string, string>> = {
  "Qwen3.5-9B-q4f16_1-MLC": "sha256-olOXnD2OHs3YCJ0kCmDUpvUDqs0zYlAl/g+s3KIu15U=",
  "Qwen3.5-9B-q4f32_1-MLC": "sha256-On13cbeZr+0zOyMtBzlxXy7vBYBnjz+5Nr5QJH6ZlcA=",
};

/** The names belong to WebLLM. It keeps the files of all its models together in them. */
export const WEBLLM_CACHES = {
  model: "webllm/model",
  config: "webllm/config",
  wasm: "webllm/wasm",
} as const;

/** WebLLM names a model by the last part of its repository. */
export const webllmModelId = (id: string): string => id.slice(id.indexOf("/") + 1);

const belongsTo = (id: string, url: string): boolean => {
  const libraryPrefix = webllmModelId(id).replace(/-MLC$/, "");
  return url.includes(`/${id}/`) || url.includes(`/${libraryPrefix}_`);
};

export const removeWebllmFiles = async (id: string): Promise<void> => {
  for (const name of Object.values(WEBLLM_CACHES)) {
    if (!(await caches.has(name))) continue;
    const cache = await caches.open(name);
    const files = (await cache.keys()).filter(({ url }) => belongsTo(id, url));
    await Promise.all(files.map((file) => cache.delete(file)));
  }
};
