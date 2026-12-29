import type { Completion } from "../providers/completion";
import type { CompletionRequest } from "../ai-request";

export interface AiRun {
  readonly jobId: string;
  /** Fingerprint of the request text. A job that runs again after a reload has the same one. */
  readonly requestKey: string;
  readonly request: CompletionRequest;
}

interface Measurement {
  readonly id: string;
  readonly at: string;
  readonly rawResponse?: string;
  readonly responseMs: number;
}

export type AiOutcome =
  | (Measurement & {
      readonly kind: "answer";
      readonly text: string;
      readonly truncated?: boolean;
      readonly usage?: Completion["usage"];
      readonly model?: string;
      readonly endpoint?: string;
      readonly thinkingLabel?: string;
    })
  | (Measurement & {
      readonly kind: "error";
      readonly name: string;
      readonly message: string;
    })
  /** The browser stopped the worker before the answer arrived. */
  | { readonly kind: "lost" }
  /** The job was forgotten, also from another tab, or it sent a newer request. */
  | { readonly kind: "cancelled" };

/** What stays on the device while a job runs. It never holds the request, because that has the key. */
export interface RunRecord {
  readonly savedAt: number;
  readonly pendingKey: string | null;
  readonly outcomes: Readonly<Record<string, AiOutcome>>;
}

export interface RunRecordStore {
  read(jobId: string): Promise<RunRecord | null>;
  write(jobId: string, record: RunRecord): Promise<void>;
  remove(jobId: string): Promise<void>;
}

export type AskProvider = (
  request: CompletionRequest,
  signal: AbortSignal,
) => Promise<string | Completion>;

export interface AiWorker {
  /** Sends a request once. The same request of the same job joins the first one or gets its answer. */
  run(run: AiRun): Promise<AiOutcome>;
  isLive(jobId: string): boolean;
  /** Stops the request of a job and removes its answers. */
  forget(jobId: string): Promise<void>;
}

interface LiveRun {
  readonly requestKey: string;
  readonly abort: AbortController;
  readonly outcome: Promise<AiOutcome>;
}

const CANCELLED: AiOutcome = { kind: "cancelled" };

/** Settles at once, because a provider library can need time to notice the end. */
const untilCancelled = (signal: AbortSignal): Promise<AiOutcome> =>
  new Promise((resolve) => {
    signal.addEventListener("abort", () => resolve(CANCELLED), { once: true });
  });

export const measure = async (
  ask: AskProvider,
  request: CompletionRequest,
  signal: AbortSignal,
): Promise<AiOutcome> => {
  const startedAt = Date.now();
  const meta = { id: crypto.randomUUID(), at: new Date(startedAt).toISOString() };
  try {
    const result = await ask(request, signal);
    return {
      ...meta,
      kind: "answer",
      ...(typeof result === "string" ? { text: result } : result),
      responseMs: Date.now() - startedAt,
    };
  } catch (error) {
    const { name, message } = error instanceof Error ? error : new Error(String(error));
    const rawResponse =
      error instanceof Error && "rawResponse" in error && typeof error.rawResponse === "string"
        ? error.rawResponse
        : "";
    return {
      ...meta,
      kind: "error",
      name,
      message,
      rawResponse,
      responseMs: Date.now() - startedAt,
    };
  }
};

export const createAiWorker = (ask: AskProvider, records: RunRecordStore): AiWorker => {
  const liveRuns = new Map<string, LiveRun>();

  const start = async (
    { jobId, requestKey, request }: AiRun,
    { signal, replacesLiveRun }: { signal: AbortSignal; replacesLiveRun: boolean },
  ): Promise<AiOutcome> => {
    const record = await records.read(jobId);
    const outcomes = record?.outcomes ?? {};
    const known = outcomes[requestKey];
    if (known) return known;
    // A request that is marked as sent but is not alive died together with an earlier worker.
    if (record?.pendingKey && !replacesLiveRun) return { kind: "lost" };

    await records.write(jobId, { savedAt: Date.now(), pendingKey: requestKey, outcomes });
    if (signal.aborted) {
      await records.remove(jobId);
      return CANCELLED;
    }
    const outcome = await Promise.race([measure(ask, request, signal), untilCancelled(signal)]);
    if (signal.aborted) return CANCELLED;
    await records.write(jobId, {
      savedAt: Date.now(),
      pendingKey: null,
      outcomes: { ...outcomes, [requestKey]: outcome },
    });
    return outcome;
  };

  return {
    run: (run) => {
      const { jobId, requestKey } = run;
      const live = liveRuns.get(jobId);
      if (live?.requestKey === requestKey) return live.outcome;
      live?.abort.abort();

      const abort = new AbortController();
      const outcome = start(run, {
        signal: abort.signal,
        replacesLiveRun: live !== undefined,
      }).finally(() => {
        if (liveRuns.get(jobId)?.abort === abort) liveRuns.delete(jobId);
      });
      liveRuns.set(jobId, { requestKey, abort, outcome });
      return outcome;
    },
    isLive: (jobId) => liveRuns.has(jobId),
    forget: async (jobId) => {
      liveRuns.get(jobId)?.abort.abort();
      liveRuns.delete(jobId);
      await records.remove(jobId);
    },
  };
};
