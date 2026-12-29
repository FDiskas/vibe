/// <reference lib="webworker" />
import { stageOfDownloadError } from "./connection";
import type { LocalModel } from "./local-model";
import type {
  FailureStage,
  LocalInput,
  TransferProgress,
  WorkerOutput,
  WorkerTask,
} from "./worker-messages";

declare const self: DedicatedWorkerGlobalScope;

export type Generate = (input: LocalInput) => Promise<string>;

/** What a library that runs models must be able to do. */
export interface ModelRuntime {
  /** The only step that may use the network. Returns the size in bytes. */
  readonly download: (
    model: LocalModel,
    onProgress: (progress: TransferProgress) => void,
  ) => Promise<number>;
  readonly load: (model: LocalModel) => Promise<Generate>;
}

const post = (message: WorkerOutput): void => self.postMessage(message, []);
const messageOf = (error: unknown): string =>
  error instanceof Error ? error.message : String(error);

class StageError extends Error {
  constructor(
    readonly stage: FailureStage,
    cause: unknown,
  ) {
    super(messageOf(cause), { cause });
  }
}

const inStage = async <Result>(
  stage: FailureStage,
  work: () => Promise<Result>,
): Promise<Result> => {
  try {
    return await work();
  } catch (error) {
    throw new StageError(stage, error);
  }
};

/** Some models write a thought block, often an empty one, also when the request turns it off. */
const withoutThoughts = (text: string): string =>
  text.replace(/^\s*<think>[\s\S]*?<\/think>\s*/, "");

const perform = async (runtime: ModelRuntime, request: WorkerTask): Promise<string> => {
  const { task, model } = request;
  if (task === "download") {
    const bytes = await runtime.download(model, post).catch((error: unknown) => {
      throw new StageError(stageOfDownloadError(error), error);
    });
    return String(bytes);
  }
  const generate = await inStage("load", () => runtime.load(model));
  return task === "answer"
    ? withoutThoughts(await inStage("run", () => generate(request.input)))
    : "";
};

/** A runtime can wait for ever on a graphics card that is gone, so the loss itself ends the work. */
const reportLostGpu = (): void => {
  if (typeof GPUAdapter === "undefined") return;
  const { requestDevice } = GPUAdapter.prototype;
  GPUAdapter.prototype.requestDevice = async function (descriptor) {
    const device = await requestDevice.call(this, descriptor);
    void device.lost.then(({ reason, message }) => {
      if (reason !== "destroyed")
        post({ error: message || "Naršyklė prarado ryšį su vaizdo plokšte.", stage: "gpu" });
    });
    return device;
  };
};

/** Connects a runtime to the page. */
export const serveModel = (runtime: ModelRuntime): void => {
  reportLostGpu();
  self.addEventListener("message", ({ data }: MessageEvent<WorkerTask>) => {
    perform(runtime, data)
      .then((text) => post({ text }))
      .catch((error: unknown) =>
        post({
          error: messageOf(error),
          stage: error instanceof StageError ? error.stage : "run",
        }),
      );
  });
};
