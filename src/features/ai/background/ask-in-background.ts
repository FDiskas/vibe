import { hashText } from "@/lib/hash";
import type { CompletionRequest } from "../ai-request";
import { askProvider } from "../ask-provider";
import type { AiMessage, AiReplies } from "./ai-messages";
import { createAiWorker, type AiOutcome, type AiRun } from "./ai-worker";
import { runRecordStore } from "./run-record-store";

const CHECK_INTERVAL_MS = 5000;
const REPLY_TIMEOUT_MS = 5000;
/** An outcome that is already on its way arrives within this time. */
const LATE_REPLY_MS = 200;

/** Does the work in this page when there is no service worker, for example in development. */
const pageWorker = createAiWorker(askProvider, runRecordStore);

const wait = (milliseconds: number): Promise<null> =>
  new Promise((resolve) => setTimeout(() => resolve(null), milliseconds));

const send = <Message extends AiMessage>(
  worker: ServiceWorker,
  message: Message,
): Promise<AiReplies[Message["type"]]> =>
  new Promise((resolve) => {
    const { port1, port2 } = new MessageChannel();
    port1.addEventListener(
      "message",
      ({ data }) => {
        port1.close();
        resolve(data);
      },
      { once: true },
    );
    port1.start();
    worker.postMessage(message, [port2]);
  });

/** Null means that the worker did not answer in time. */
const askIsLive = (worker: ServiceWorker, jobId: string): Promise<boolean | null> =>
  Promise.race([send(worker, { type: "is-live", jobId }), wait(REPLY_TIMEOUT_MS)]);

const activeServiceWorker = async (): Promise<ServiceWorker | null> =>
  (await navigator.serviceWorker?.getRegistration())?.active ?? null;

/** A worker of a deployment without background work does not answer. */
const findServiceWorker = async (jobId: string): Promise<ServiceWorker | null> => {
  const worker = await activeServiceWorker();
  return worker && (await askIsLive(worker, jobId)) !== null ? worker : null;
};

/**
 * The browser can stop a worker without a word, so this asks regularly if the request is alive.
 * Sending the request again is safe: the worker returns its answer or says that it was lost.
 */
const runInServiceWorker = async (
  worker: ServiceWorker,
  run: AiRun,
  signal: AbortSignal,
): Promise<AiOutcome> => {
  let reply = send(worker, { type: "run", run });
  for (;;) {
    const outcome = await Promise.race([reply, wait(CHECK_INTERVAL_MS)]);
    if (outcome) return outcome;
    const isLive = await askIsLive(worker, run.jobId);
    // The job is over for this page, and its record is gone, so a new message would start it again.
    signal.throwIfAborted();
    if (isLive) continue;
    const lateOutcome = await Promise.race([reply, wait(LATE_REPLY_MS)]);
    if (lateOutcome) return lateOutcome;
    signal.throwIfAborted();
    reply = Promise.race([reply, send(worker, { type: "run", run })]);
  }
};

const rejectOnAbort = (signal: AbortSignal): Promise<never> =>
  new Promise((_, reject) => {
    signal.addEventListener("abort", () => reject(signal.reason), { once: true });
  });

/** Sends one request of a job outside the page, so a reload does not cancel it. */
export const askInBackground = async (
  jobId: string,
  request: CompletionRequest,
  signal: AbortSignal,
): Promise<AiOutcome> => {
  const run: AiRun = {
    jobId,
    request,
    requestKey: await hashText(
      JSON.stringify({ ...request, credential: { ...request.credential, secret: undefined } }),
    ),
  };
  const worker = await findServiceWorker(jobId);
  signal.throwIfAborted();
  return Promise.race([
    worker ? runInServiceWorker(worker, run, signal) : pageWorker.run(run),
    rejectOnAbort(signal),
  ]);
};

/** Stops what still runs for a job and removes its stored answers. */
export const forgetInBackground = async (jobId: string): Promise<void> => {
  const forgetInWorker = async (): Promise<void> => {
    const worker = await activeServiceWorker();
    if (!worker) return;
    await Promise.race([send(worker, { type: "forget", jobId }), wait(REPLY_TIMEOUT_MS)]);
  };
  await Promise.all([forgetInWorker(), pageWorker.forget(jobId)]);
};
