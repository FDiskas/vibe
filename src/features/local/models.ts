export const embedding = "Xenova/multilingual-e5-small";
export const models: Record<string, { name: string; mb: number }> = {
  [embedding]: { name: "Multilingual E5 small", mb: 135 },
  ...Object.fromEntries(
    ["0.8", "2", "4"].map((size, i) => [
      "onnx-community/Qwen3.5-" + size + "B-ONNX-OPT",
      { name: "Qwen3.5 " + size + "B", mb: [950, 1750, 3050][i] },
    ]),
  ),
};
export const modelCache = (id: string) => "local-model-v2-" + id;
export function selectModel(mobile: boolean, memory: number, cores: number, maxBuffer: number) {
  const weak = memory <= 4 || cores <= 4 || maxBuffer < 1_000_000_000;
  const size = weak ? "0.8" : mobile || maxBuffer < 2_100_000_000 ? "2" : "4";
  return "onnx-community/Qwen3.5-" + size + "B-ONNX-OPT";
}
export interface Device {
  model: string | null;
  reason: string;
}
export const isPhone = (): boolean => /Android|iPhone|iPad|Mobile/i.test(navigator.userAgent);

export async function inspectDevice(): Promise<Device> {
  try {
    const nav = navigator as Navigator & {
      deviceMemory?: number;
      gpu?: {
        requestAdapter: () => Promise<{
          limits: { maxBufferSize: number };
          features: Set<string>;
        } | null>;
      };
    };
    const gpu = await nav.gpu?.requestAdapter();
    if (gpu && typeof caches !== "undefined" && typeof Worker !== "undefined") {
      return {
        model: selectModel(
          isPhone(),
          nav.deviceMemory ?? 8,
          nav.hardwareConcurrency || 6,
          gpu.limits.maxBufferSize,
        ),
        reason: "",
      };
    }
  } catch {
    /* Blocked devices use the same fallback as an unavailable adapter. */
  }
  return {
    model: null,
    reason: "WebGPU neprieinamas. Vietiniai modeliai išjungti. „Auto“ naudos pigų API.",
  };
}
export interface LocalInput {
  system: string;
  user: string;
  images: { mimeType: string; base64: string }[];
  maxTokens: number;
  sentences?: readonly string[] | undefined;
}
export interface WorkerInput {
  id: string;
  input?: LocalInput | undefined;
}
export type WorkerOutput = { loaded: number } | { text: string } | { error: string };
