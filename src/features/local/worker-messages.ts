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

/**
 * Where a model stopped. Only "load" and "gpu" say that the model does not fit this device.
 * After "network" a next attempt continues, and "storage" means that the browser has no room.
 */
export type FailureStage = "download" | "network" | "storage" | "load" | "run" | "gpu";

export interface TransferProgress {
  /** All bytes of the model on this device, also those of an earlier attempt. */
  readonly loaded: number;
  /** The bytes that this attempt got from the network. Only they tell the speed. */
  readonly received: number;
}

export type WorkerOutput =
  | TransferProgress
  | { readonly text: string }
  | { readonly error: string; readonly stage: FailureStage };
