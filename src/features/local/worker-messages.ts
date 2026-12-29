import type { LocalModel } from "./local-model";

export interface LocalInput {
  readonly system: string;
  readonly user: string;
  readonly images: ReadonlyArray<{ readonly mimeType: string; readonly base64: string }>;
  readonly maxTokens: number;
  readonly sentences?: readonly string[] | undefined;
}

/** Each task gets its own worker, because only the end of a worker frees all graphics memory. */
export type WorkerTask =
  | { readonly task: "download"; readonly model: LocalModel }
  | { readonly task: "load"; readonly model: LocalModel }
  | { readonly task: "answer"; readonly model: LocalModel; readonly input: LocalInput };

/** Where a model stopped. Only "load" and "gpu" say that the model does not fit this device. */
export type FailureStage = "download" | "load" | "run" | "gpu";

export type WorkerOutput =
  | { readonly loaded: number }
  | { readonly text: string }
  | { readonly error: string; readonly stage: FailureStage };
