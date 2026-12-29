/// <reference lib="webworker" />
import {
  AutoConfig,
  AutoModelForCausalLM,
  AutoModelForImageTextToText,
  AutoProcessor,
  AutoTokenizer,
  env,
  ModelRegistry,
  pipeline,
  RawImage,
  Tensor,
} from "@huggingface/transformers";
import { embeddingModel } from "./curated-models";
import { modelCache, usableContext, type LocalModel } from "./local-model";
import { modelFetch } from "./model-fetch";
import { buildPrompt } from "./prompt";
import { prepareInputs } from "./vision-input";
import { serveModel, type Generate, type ModelRuntime } from "./worker-host";
import type { LocalInput } from "./worker-messages";

declare const self: DedicatedWorkerGlobalScope;

const wasm = env.backends.onnx.wasm!;
const root = `${self.location.origin}/inference/ort-wasm-simd-threaded.asyncify.`;
wasm.wasmPaths = { mjs: `${root}mjs`, wasm: `${root}wasm` };
wasm.numThreads = 1;
env.useWasmCache = false;
env.allowLocalModels = false;
env.useBrowserCache = false;

const EMBEDDING_OPTIONS = { device: "wasm", dtype: "q8" } as const;

const gpuOptions = async ({ dtype }: LocalModel) => {
  const adapter = await navigator.gpu?.requestAdapter();
  if (!adapter) throw new Error("WebGPU neprieinamas.");
  const usual = adapter.features.has("shader-f16") ? "q4f16" : "q4";
  return { device: "webgpu", dtype: dtype ?? usual } as const;
};

const loadEmbedding = async (id: string): Promise<Generate> => {
  const embed = await pipeline("feature-extraction", id, EMBEDDING_OPTIONS);
  return async ({ sentences = [] }) => {
    const vectors = [];
    for (const sentence of sentences) {
      const result = await embed(`query: ${sentence}`, { pooling: "mean", normalize: true });
      vectors.push(Array.from(result.data, Number));
    }
    return JSON.stringify({ vectors, related: null });
  };
};

const toImage = ({ base64, mimeType }: LocalInput["images"][number]): Promise<RawImage> =>
  RawImage.fromBlob(new Blob([Uint8Array.fromBase64(base64)], { type: mimeType }));

const checkContext = (model: LocalModel, promptTokens: number, { maxTokens }: LocalInput): void => {
  if (promptTokens + maxTokens > usableContext(model)) throw new Error("LOCAL_CONTEXT");
};

const newTokens = (output: unknown, promptTokens: number): Tensor => {
  if (!(output instanceof Tensor)) throw new Error("Missing token IDs");
  return output.slice(null, [promptTokens, output.dims.at(-1) ?? promptTokens]);
};

const loadVisionChat = async (model: LocalModel): Promise<Generate> => {
  const processor = await AutoProcessor.from_pretrained(model.id, {});
  const network = await AutoModelForImageTextToText.from_pretrained(
    model.id,
    await gpuOptions(model),
  );
  return async (input) => {
    const images = await Promise.all(input.images.map(toImage));
    const prompt = buildPrompt(input, (messages, options) =>
      processor.apply_chat_template(messages, options),
    );
    const { model_type: modelType } = network.config;
    const inputs = await prepareInputs(processor, { prompt, images, modelType });
    const promptTokens: number = inputs.input_ids.dims.at(-1);
    checkContext(model, promptTokens, input);
    const output = await network.generate({
      ...inputs,
      max_new_tokens: input.maxTokens,
      do_sample: false,
    });
    const [text = ""] = processor.batch_decode(newTokens(output, promptTokens), {
      skip_special_tokens: true,
    });
    return text;
  };
};

const loadTextChat = async (model: LocalModel): Promise<Generate> => {
  const tokenizer = await AutoTokenizer.from_pretrained(model.id);
  const network = await AutoModelForCausalLM.from_pretrained(model.id, await gpuOptions(model));
  return async (input) => {
    const prompt = buildPrompt(input, (messages, options) =>
      tokenizer.apply_chat_template(messages, { ...options, tokenize: false }),
    );
    const inputs = tokenizer(prompt, { add_special_tokens: false });
    const promptTokens = inputs.input_ids.dims.at(-1) ?? 0;
    checkContext(model, promptTokens, input);
    const output = await network.generate({
      ...inputs,
      max_new_tokens: input.maxTokens,
      do_sample: false,
    });
    const [text = ""] = tokenizer.batch_decode(newTokens(output, promptTokens), {
      skip_special_tokens: true,
    });
    return text;
  };
};

const isEmbedding = ({ id }: LocalModel): boolean => id === embeddingModel.id;

/** Says so before gigabytes are downloaded, not after. */
const checkSupport = async ({ id, vision }: LocalModel): Promise<void> => {
  const { model_type: type } = await AutoConfig.from_pretrained(id);
  const family = vision ? AutoModelForImageTextToText : AutoModelForCausalLM;
  if (type && !family.supports(type))
    throw new Error(`Ši programėlės versija nepalaiko „${type}“ modelių.`);
};

/** Finds the small files that the list of the library leaves out, for example a chat template. */
const readSmallFiles = ({ id, vision }: LocalModel): Promise<unknown> =>
  vision ? AutoProcessor.from_pretrained(id, {}) : AutoTokenizer.from_pretrained(id);

const measureCache = async (cache: Cache): Promise<number> => {
  let bytes = 0;
  for (const key of await cache.keys())
    bytes += Number((await cache.match(key))?.headers.get("content-length") ?? 0);
  return bytes;
};

const download: ModelRuntime["download"] = async (model, onProgress) => {
  const cache = await caches.open(modelCache(model.id));
  let downloaded = 0;
  env.fetch = modelFetch(model.id, cache, true, (loaded) => {
    downloaded = loaded;
    onProgress(loaded);
  });
  if (!isEmbedding(model)) await checkSupport(model);
  await readSmallFiles(model);
  const options = isEmbedding(model) ? EMBEDDING_OPTIONS : await gpuOptions(model);
  for (const file of await ModelRegistry.get_files(model.id, options)) {
    const response = await env.fetch(`https://huggingface.co/${model.id}/resolve/main/${file}`);
    if (!response.ok) throw new Error(`Nepavyko atsisiųsti ${file} (HTTP ${response.status}).`);
    await response.body?.cancel();
  }
  const bytes = (await measureCache(cache)) || downloaded;
  if (!bytes) throw new Error("Modelis neišsaugotas.");
  return bytes;
};

/** Reads only the cache of this model, so an answer never starts a download. */
const load: ModelRuntime["load"] = async (model) => {
  env.fetch = modelFetch(model.id, await caches.open(modelCache(model.id)), false, () => {});
  if (isEmbedding(model)) return loadEmbedding(model.id);
  return model.vision ? loadVisionChat(model) : loadTextChat(model);
};

serveModel({ download, load });
