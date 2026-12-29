/// <reference lib="webworker" />
import { modelFetch } from "./model-fetch";
import {
  AutoProcessor,
  Qwen3_5ForConditionalGeneration,
  RawImage,
  Tensor,
  pipeline,
  env,
} from "@huggingface/transformers";
import { embedding, modelCache, models, type WorkerInput, type WorkerOutput } from "./models";

declare const self: DedicatedWorkerGlobalScope;
const post = (message: WorkerOutput) => self.postMessage(message, []);
const wasm = env.backends.onnx.wasm!;
const root = self.location.origin + "/inference/ort-wasm-simd-threaded.asyncify.";
wasm.wasmPaths = { mjs: root + "mjs", wasm: root + "wasm" };
wasm.numThreads = 1;
env.useWasmCache = false;
env.allowLocalModels = false;
env.useBrowserCache = false;

// Only a dedicated install request may fetch weights. Inference reads this model's cache exclusively.
async function processRequest({ id, input }: WorkerInput) {
  if (!Object.hasOwn(models, id)) throw new Error("Unknown model");
  const cache = await caches.open(modelCache(id));
  let downloaded = 0;
  env.fetch = modelFetch(id, cache, !input, (loaded) => {
    downloaded = loaded;
    post({ loaded });
  });
  let text = "";
  if (id === embedding) {
    const embed = await pipeline("feature-extraction", id, { device: "wasm", dtype: "q8" });
    if (input?.sentences) {
      const vectors = [];
      for (const sentence of input.sentences) {
        const result = await embed("query: " + sentence, { pooling: "mean", normalize: true });
        vectors.push(Array.from(result.data, Number));
      }
      text = JSON.stringify({ vectors, related: null });
    }
  } else {
    const gpu = await navigator.gpu.requestAdapter();
    if (!gpu) throw new Error("WebGPU neprieinamas.");
    const dtype = gpu.features.has("shader-f16") ? "q4f16" : "q4";
    const processor = await AutoProcessor.from_pretrained(id, {});
    const model = await Qwen3_5ForConditionalGeneration.from_pretrained(id, {
      device: "webgpu",
      dtype,
    });
    if (input) {
      const images = await Promise.all(
        input.images.map((i) =>
          RawImage.fromBlob(new Blob([Uint8Array.fromBase64(i.base64)], { type: i.mimeType })),
        ),
      );
      const template = { add_generation_prompt: true, enable_thinking: false };
      const prompt = processor.apply_chat_template(
        [
          { role: "system", content: input.system },
          {
            role: "user",
            content: [...images.map(() => ({ type: "image" })), { type: "text", text: input.user }],
          },
        ],
        template,
      );
      const inputs = await processor(prompt, images.length ? images : null);
      if (inputs.input_ids.dims.at(-1) + input.maxTokens > 8192) throw new Error("LOCAL_CONTEXT");
      const result = await model.generate({
        ...inputs,
        max_new_tokens: input.maxTokens,
        do_sample: false,
      });
      if (!(result instanceof Tensor)) throw new Error("Missing token IDs");
      text =
        processor.batch_decode(result.slice(null, [inputs.input_ids.dims.at(-1), null]), {
          skip_special_tokens: true,
        })[0] ?? "";
    }
  }
  if (!input) {
    let size = 0;
    for (const key of await cache.keys())
      size += Number((await cache.match(key))?.headers.get("content-length") ?? 0);
    size = Math.max(downloaded, size);
    if (!size) throw new Error("Modelis neišsaugotas.");
    return String(size);
  }
  return text;
}
self.addEventListener("message", ({ data }: MessageEvent<WorkerInput>) => {
  processRequest(data)
    .then((text) => post({ text }))
    .catch((error: unknown) =>
      post({ error: error instanceof Error ? error.message : String(error) }),
    );
});
