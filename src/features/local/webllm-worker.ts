/// <reference lib="webworker" />
import { MLCEngine, prebuiltAppConfig, type AppConfig } from "@mlc-ai/web-llm";
import { usableContext, type LocalModel } from "./local-model";
import { createByteCounter, storeFile } from "./store-file";
import { WEBLLM_CACHES, WEBLLM_LIBRARY_HASHES, webllmModelId } from "./webllm-files";
import { serveModel, type Generate, type ModelRuntime } from "./worker-host";

/** The library is a program from another site, so only the exact known file may run. */
const findRecord = ({ id }: LocalModel) => {
  const recordId = webllmModelId(id);
  const record = prebuiltAppConfig.model_list.find(({ model_id: other }) => other === recordId);
  const hash = WEBLLM_LIBRARY_HASHES[recordId];
  if (!record || !hash) throw new Error("Nežinomas vietinis modelis.");
  return { ...record, integrity: { model_lib: hash } };
};

interface Shards {
  readonly records: ReadonlyArray<{ readonly dataPath: string }>;
}

const sizeOf = ({ headers }: Response): number => Number(headers.get("content-length") ?? 0);

/** Stores the files under the names that WebLLM looks for, with progress and clear errors. */
const download: ModelRuntime["download"] = async (model, onProgress) => {
  const { model: repository, model_lib: library } = findRecord(model);
  const base = `${repository}/resolve/main/`;
  const [weights, config, wasm] = await Promise.all([
    caches.open(WEBLLM_CACHES.model),
    caches.open(WEBLLM_CACHES.config),
    caches.open(WEBLLM_CACHES.wasm),
  ]);
  let bytes = 0;
  const counter = createByteCounter(onProgress);
  const fetchFile = async (cache: Cache, url: string): Promise<Response> => {
    const cached = await cache.match(url);
    if (cached) counter.add(sizeOf(cached));
    const response = cached ?? (await fetch(url));
    if (!response.ok) throw new Error(`Nepavyko atsisiųsti ${url} (HTTP ${response.status}).`);
    const stored = cached ?? (await storeFile(cache, url, { response, counter }));
    bytes += sizeOf(stored);
    return stored;
  };
  await fetchFile(wasm, library);
  await fetchFile(config, `${base}mlc-chat-config.json`);
  await fetchFile(weights, `${base}tokenizer.json`);
  const shards = await fetchFile(weights, `${base}tensor-cache.json`);
  const { records } = (await shards.json()) as Shards;
  for (const { dataPath } of records) await fetchFile(weights, base + dataPath);
  return bytes || model.downloadBytes;
};

const isTooLong = (error: unknown): boolean =>
  error instanceof Error && error.name === "ContextWindowSizeExceededError";

const answerWith =
  (engine: MLCEngine, model: LocalModel): Generate =>
  async ({ system, user, maxTokens }) => {
    const { choices, usage } = await engine.chat.completions
      .create({
        messages: [
          { role: "system", content: system },
          { role: "user", content: user },
        ],
        max_tokens: maxTokens,
        temperature: 0,
        extra_body: { enable_thinking: false },
      })
      .catch((error: unknown) => {
        throw isTooLong(error) ? new Error("LOCAL_CONTEXT", { cause: error }) : error;
      });
    const [choice] = choices;
    const wantedTokens = (usage?.prompt_tokens ?? 0) + maxTokens;
    if (choice?.finish_reason === "length" && wantedTokens > usableContext(model))
      throw new Error("LOCAL_CONTEXT");
    return choice?.message.content ?? "";
  };

const load: ModelRuntime["load"] = async (model) => {
  const record = findRecord(model);
  const appConfig: AppConfig = { cacheBackend: "cache", model_list: [record] };
  const engine = new MLCEngine({ appConfig });
  await engine.reload(record.model_id, { context_window_size: usableContext(model) });
  return answerWith(engine, model);
};

serveModel({ download, load });
