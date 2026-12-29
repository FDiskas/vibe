import type { DeviceInfo } from "./device-info";
import type { LocalModel } from "./local-model";

const GB = 1e9;
const MB = 1e6;

/** Compares sentences for the related decisions. It cannot chat, so the picker does not offer it. */
export const embeddingModel: LocalModel = {
  id: "Xenova/multilingual-e5-small",
  name: "Multilingual E5 small",
  runtime: "transformers",
  downloadBytes: 135 * MB,
  memoryBytes: 0.3 * GB,
  largestBufferBytes: null,
  vision: false,
  contextTokens: 512,
  note: "sakinių palyginimas, skaičiuoja procesorius",
};

const QWEN_CONTEXT = 262_144;
const GEMMA_CONTEXT = 131_072;

const verified = (
  id: string,
  details: Omit<LocalModel, "id" | "runtime" | "vision"> & Partial<LocalModel>,
): LocalModel => ({ id, runtime: "transformers", vision: true, ...details });

const QWEN_9B = {
  name: "Qwen3.5 9B",
  runtime: "webllm",
  vision: false,
  contextTokens: QWEN_CONTEXT,
  note: "daugiau proto, reikia galingo GPU",
} as const;

/**
 * From the weakest answers to the best ones. Each ran jobs of this app in Chrome with a real
 * graphics card. The memory is the most that WebGPU buffers took with the longest prompt.
 */
const CURATED: ReadonlyArray<LocalModel> = [
  verified("onnx-community/Qwen3.5-0.8B-ONNX-OPT", {
    name: "Qwen3.5 0.8B",
    downloadBytes: 0.68 * GB,
    memoryBytes: 2.1 * GB,
    largestBufferBytes: 0.13 * GB,
    contextTokens: QWEN_CONTEXT,
    note: "greičiausias, silpniausias",
  }),
  verified("onnx-community/Qwen3.5-2B-ONNX-OPT", {
    name: "Qwen3.5 2B",
    downloadBytes: 1.6 * GB,
    memoryBytes: 3 * GB,
    largestBufferBytes: 0.26 * GB,
    contextTokens: QWEN_CONTEXT,
    note: "greitas, silpnesnis",
  }),
  verified("onnx-community/gemma-4-E2B-it-ONNX", {
    name: "Gemma 4 E2B",
    downloadBytes: 3.4 * GB,
    memoryBytes: 6.7 * GB,
    largestBufferBytes: 1.18 * GB,
    contextTokens: GEMMA_CONTEXT,
    note: "greitas, geras mažiems darbams",
  }),
  verified("onnx-community/Qwen3.5-4B-ONNX-OPT", {
    name: "Qwen3.5 4B",
    downloadBytes: 3.02 * GB,
    memoryBytes: 6.2 * GB,
    largestBufferBytes: 0.32 * GB,
    contextTokens: QWEN_CONTEXT,
    note: "subalansuotas",
  }),
  verified("onnx-community/gemma-4-E4B-it-ONNX", {
    name: "Gemma 4 E4B",
    downloadBytes: 5.2 * GB,
    memoryBytes: 8.7 * GB,
    largestBufferBytes: 1.41 * GB,
    contextTokens: GEMMA_CONTEXT,
    note: "subalansuotas, didesnis atsisiuntimas",
  }),
  verified("mlc-ai/Qwen3.5-9B-q4f16_1-MLC", {
    ...QWEN_9B,
    downloadBytes: 5.07 * GB,
    memoryBytes: 6.8 * GB,
    largestBufferBytes: 0.51 * GB,
  }),
];

/**
 * Another build of the 9B model, for a graphics card that cannot compute with 16-bit numbers.
 * It was not measured: its memory comes from the list of WebLLM.
 */
const QWEN_9B_F32 = verified("mlc-ai/Qwen3.5-9B-q4f32_1-MLC", {
  ...QWEN_9B,
  downloadBytes: 5.07 * GB,
  memoryBytes: 7.6 * GB,
  largestBufferBytes: null,
});

const ALL = [...CURATED, QWEN_9B_F32, embeddingModel];

export const curatedModelsFor = ({
  hasF16,
}: Pick<DeviceInfo, "hasF16">): ReadonlyArray<LocalModel> =>
  hasF16 === false
    ? CURATED.map((model) => (model.runtime === "webllm" ? QWEN_9B_F32 : model))
    : CURATED;

export const findCurated = (id: string): LocalModel | undefined =>
  ALL.find((model) => model.id === id);

export const isCurated = (id: string): boolean => findCurated(id) !== undefined;

/** The list goes from the weakest answers to the best ones. An unknown model gets -1. */
export const qualityRank = (id: string): number => ALL.findIndex((model) => model.id === id);

const WEAK_MEMORY_GB = 4;
const WEAK_CORES = 4;
const ASSUMED_MEMORY_GB = 8;
const ASSUMED_CORES = 6;
const SMALL_BUFFER_BYTES = 1e9;
const USUAL_BUFFER_BYTES = 2.1e9;

/**
 * The model until the user picks one. The rule stays the same as before the picker existed, so
 * a model that is already on the device stays in use.
 */
export const defaultModelId = ({
  memoryGb,
  cores,
  maxBufferBytes,
  isPhone,
}: Pick<DeviceInfo, "memoryGb" | "cores" | "maxBufferBytes" | "isPhone">): string => {
  const buffer = maxBufferBytes ?? 0;
  const isWeak =
    (memoryGb ?? ASSUMED_MEMORY_GB) <= WEAK_MEMORY_GB ||
    (cores ?? ASSUMED_CORES) <= WEAK_CORES ||
    buffer < SMALL_BUFFER_BYTES;
  const size = isWeak ? "0.8" : isPhone || buffer < USUAL_BUFFER_BYTES ? "2" : "4";
  return `onnx-community/Qwen3.5-${size}B-ONNX-OPT`;
};
