import type { GpuDtype, LocalModel } from "./local-model";

export interface HubFile {
  readonly path: string;
  readonly size: number;
}

/** From the smallest files to the largest. The first complete one wins. */
const DTYPES: ReadonlyArray<{ readonly dtype: GpuDtype; readonly suffix: string }> = [
  { dtype: "q4f16", suffix: "_q4f16" },
  { dtype: "q4", suffix: "_q4" },
  { dtype: "fp16", suffix: "_fp16" },
  { dtype: "fp32", suffix: "" },
];
const NEEDS_F16: ReadonlyArray<GpuDtype> = ["q4f16", "fp16"];

/** The parts of a chat model. Transformers.js loads one of these pairs. */
const TEXT_PARTS = ["model"];
const VISION_PARTS = ["embed_tokens", "decoder_model_merged", "vision_encoder"];
const OPTIONAL_PARTS = ["audio_encoder"];

/** An estimate: with a long prompt most verified models took about twice the size of their files. */
const WORK_FACTOR = 2;

const sizeOfPart = (files: ReadonlyArray<HubFile>, part: string, suffix: string): number => {
  const name = `onnx/${part}${suffix}.onnx`;
  if (!files.some(({ path }) => path === name)) return 0;
  return files
    .filter(({ path }) => path === name || path.startsWith(`${name}_data`))
    .reduce((sum, { size }) => sum + size, 0);
};

export interface ModelFiles {
  readonly dtype: GpuDtype;
  readonly downloadBytes: number;
  readonly memoryBytes: number;
}

/** Picks the smallest files that this graphics card can run, or null when there are none. */
export const pickFiles = (
  files: ReadonlyArray<HubFile>,
  { vision, hasF16 }: Pick<LocalModel, "vision"> & { readonly hasF16: boolean },
): ModelFiles | null => {
  const required = vision ? VISION_PARTS : TEXT_PARTS;
  for (const { dtype, suffix } of DTYPES) {
    if (!hasF16 && NEEDS_F16.includes(dtype)) continue;
    const sizes = required.map((part) => sizeOfPart(files, part, suffix));
    if (sizes.includes(0)) continue;
    const optional = vision ? OPTIONAL_PARTS.map((part) => sizeOfPart(files, part, suffix)) : [];
    const downloadBytes = [...sizes, ...optional].reduce((sum, size) => sum + size, 0);
    return { dtype, downloadBytes, memoryBytes: Math.round(downloadBytes * WORK_FACTOR) };
  }
  return null;
};
