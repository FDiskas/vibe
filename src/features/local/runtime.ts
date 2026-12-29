import type { LocalRuntime } from "./local-model";
import type { FailureStage, TransferProgress, WorkerOutput, WorkerTask } from "./worker-messages";

const WORKER_URLS: Record<LocalRuntime, string> = {
  transformers: "/inference/worker.js",
  webllm: "/inference/webllm-worker.js",
};

/** One local model fills the memory of the graphics card, so tabs and tasks share one turn. */
export const LOCAL_MODEL_LOCK = "vibe-local-model";

export const withLocalModelLock = <Result>(
  signal: AbortSignal,
  work: () => Promise<Result>,
): Promise<Result> => navigator.locks.request(LOCAL_MODEL_LOCK, { signal }, work);

export class WorkerError extends Error {
  override readonly name = "WorkerError";
  constructor(
    message: string,
    readonly stage: FailureStage,
  ) {
    super(message);
  }
}

interface RunOptions {
  readonly signal: AbortSignal;
  readonly onProgress?: (progress: TransferProgress) => void;
}

/** Runs one task in its own worker. The end of the worker frees the memory of the model. */
export const runWorker = async (
  request: WorkerTask,
  { signal, onProgress }: RunOptions,
): Promise<string> => {
  signal.throwIfAborted();
  const worker = new Worker(WORKER_URLS[request.model.runtime], { type: "module" });
  try {
    return await new Promise<string>((resolve, reject) => {
      signal.addEventListener("abort", () => reject(signal.reason), { once: true });
      worker.addEventListener("error", ({ message }) =>
        reject(new WorkerError(message || "Nepavyko paleisti vietinio modelio.", "run")),
      );
      worker.addEventListener("message", ({ data }: MessageEvent<WorkerOutput>) => {
        if ("loaded" in data) onProgress?.(data);
        else if ("error" in data) reject(new WorkerError(data.error, data.stage));
        else resolve(data.text);
      });
      worker.postMessage(request, []);
    });
  } finally {
    worker.terminate();
  }
};

export const isModelFailure = (error: unknown): error is WorkerError =>
  error instanceof WorkerError && (error.stage === "load" || error.stage === "gpu");
