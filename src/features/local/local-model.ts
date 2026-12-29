/** The program in the browser that runs a model. */
export type LocalRuntime = "transformers" | "webllm";
export type GpuDtype = "q4f16" | "q4" | "fp16" | "fp32";

export interface LocalModel {
  /** The repository on "Hugging Face". */
  readonly id: string;
  readonly name: string;
  readonly runtime: LocalRuntime;
  /** Set when the repository does not have the usual files for this device. */
  readonly dtype?: GpuDtype;
  readonly downloadBytes: number;
  /** An estimate of the graphics memory that the weights and the work need together. */
  readonly memoryBytes: number;
  /** The largest single buffer, which no runtime can split. Null when nobody measured it. */
  readonly largestBufferBytes: number | null;
  readonly vision: boolean;
  /** Null when the catalog does not tell it. */
  readonly contextTokens: number | null;
  readonly note: string;
}

/** The app gives a local model at most this many tokens for the request and the answer together. */
export const LOCAL_CONTEXT_TOKENS = 8192;

export const usableContext = ({ contextTokens }: Pick<LocalModel, "contextTokens">): number =>
  Math.min(contextTokens ?? LOCAL_CONTEXT_TOKENS, LOCAL_CONTEXT_TOKENS);

/** Downloads of earlier versions of the app are under the same name, so it must not change. */
export const modelCache = (id: string): string => `local-model-v2-${id}`;

/** A readable name for a model that this device knows only by its repository. */
export const nameFromId = (id: string): string =>
  (id.split("/").at(-1) ?? id).replace(/(?:-(?:ONNX|MLC|OPT|web))+$/i, "").replaceAll(/[-_]/g, " ");
