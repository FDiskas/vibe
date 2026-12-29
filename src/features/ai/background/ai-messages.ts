import type { AiOutcome, AiRun, AiWorker } from "./ai-worker";

export type AiMessage =
  | { readonly type: "run"; readonly run: AiRun }
  | { readonly type: "is-live"; readonly jobId: string }
  | { readonly type: "forget"; readonly jobId: string };

/** The reply to each message of a page. */
export interface AiReplies {
  readonly run: AiOutcome;
  readonly "is-live": boolean;
  readonly forget: null;
}

export const answerAiMessage = async (
  worker: AiWorker,
  message: AiMessage,
): Promise<AiReplies[AiMessage["type"]]> => {
  switch (message.type) {
    case "run":
      return worker.run(message.run);
    case "is-live":
      return worker.isLive(message.jobId);
    case "forget":
      await worker.forget(message.jobId);
      return null;
  }
};
