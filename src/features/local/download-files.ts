import type { LocalModel } from "./local-model";
import { runWorker, WorkerError } from "./runtime";
import type { TransferProgress } from "./worker-messages";

/** The app repairs a short loss of the network by itself, and asks the user only after these. */
const RETRY_DELAYS_MS = [1000, 4000, 10_000];
/** A dead connection can stay open without an error, for example after a change of the network. */
const STALL_MS = 60_000;
const STALL_CHECK_MS = 5000;

export type TransferPhase = "downloading" | "reconnecting" | "offline";

interface TransferOptions {
  readonly signal: AbortSignal;
  readonly onProgress: (progress: TransferProgress) => void;
  readonly onPhase: (phase: TransferPhase) => void;
}

export const isConnectionFailure = (error: unknown): boolean =>
  error instanceof WorkerError && error.stage === "network";

const waitForAbort = (signal: AbortSignal, start: (done: () => void) => () => void) =>
  new Promise<void>((resolve, reject) => {
    const stop = start(() => {
      signal.removeEventListener("abort", abort);
      resolve();
    });
    const abort = (): void => {
      stop();
      reject(signal.reason);
    };
    if (signal.aborted) abort();
    else signal.addEventListener("abort", abort, { once: true });
  });

const pause = (ms: number, signal: AbortSignal): Promise<void> =>
  waitForAbort(signal, (done) => {
    const timer = setTimeout(done, ms);
    return () => clearTimeout(timer);
  });

const waitUntilOnline = (signal: AbortSignal): Promise<void> =>
  waitForAbort(signal, (done) => {
    window.addEventListener("online", done, { once: true });
    return () => window.removeEventListener("online", done);
  });

const attempt = async (
  model: LocalModel,
  signal: AbortSignal,
  onProgress: TransferOptions["onProgress"],
): Promise<number> => {
  const stall = new AbortController();
  let movedAt = Date.now();
  const watchdog = setInterval(() => {
    if (Date.now() - movedAt > STALL_MS)
      stall.abort(new WorkerError("Ryšys nustojo siųsti duomenis.", "network"));
  }, STALL_CHECK_MS);
  try {
    const bytes = await runWorker(
      { task: "download", model },
      {
        signal: AbortSignal.any([signal, stall.signal]),
        onProgress: (progress) => {
          movedAt = Date.now();
          onProgress(progress);
        },
      },
    );
    return Number(bytes);
  } finally {
    clearInterval(watchdog);
  }
};

/** Downloads the files of a model and returns their size. Each attempt continues the last one. */
export const downloadFiles = async (
  model: LocalModel,
  { signal, onProgress, onPhase }: TransferOptions,
): Promise<number> => {
  let failures = 0;
  const report = (progress: TransferProgress): void => {
    onProgress(progress);
    if (progress.received === 0) return;
    // Bytes that arrive prove that the connection works, so the count starts again.
    failures = 0;
    onPhase("downloading");
  };
  for (;;) {
    try {
      return await attempt(model, signal, report);
    } catch (error) {
      signal.throwIfAborted();
      const delay = RETRY_DELAYS_MS[failures];
      if (!isConnectionFailure(error) || delay === undefined) throw error;
      failures += 1;
      if (!navigator.onLine) {
        onPhase("offline");
        await waitUntilOnline(signal);
      }
      onPhase("reconnecting");
      await pause(delay, signal);
    }
  }
};
