import type { JobLogId } from "@/db/schema";
import type { CompletionRequest } from "@/features/ai/ai-request";
import { askInBackground } from "@/features/ai/background/ask-in-background";
import { runAiTask } from "@/features/ai/run-ai-task";
import type { AiSetup } from "@/features/settings/setting-store";
import { JobCancelledError, JobInterruptedError, JobRequestError } from "./job-errors";
import type { JobContext } from "./job-runner";

export interface JobUsage {
  readonly contextChars: number;
  readonly outputChars: number;
  /** Null until the provider answers. */
  readonly responseMs: number | null;
}

interface JobAiOptions {
  readonly jobId: JobLogId;
  readonly setup: AiSetup;
  readonly signal: AbortSignal;
  readonly onUsage: (usage: JobUsage) => void;
}

/** Gives a job its AI calls and counts what they send, receive and wait for. */
export const createJobAsk = ({
  jobId,
  setup,
  signal,
  onUsage,
}: JobAiOptions): JobContext["ask"] => {
  let usage: JobUsage = { contextChars: 0, outputChars: 0, responseMs: null };
  const addUsage = (added: Partial<JobUsage>): void => {
    usage = {
      contextChars: usage.contextChars + (added.contextChars ?? 0),
      outputChars: usage.outputChars + (added.outputChars ?? 0),
      responseMs:
        added.responseMs === undefined
          ? usage.responseMs
          : (usage.responseMs ?? 0) + (added.responseMs ?? 0),
    };
    onUsage(usage);
  };

  const complete = async (request: CompletionRequest): Promise<string> => {
    addUsage({ contextChars: request.system.length + request.user.length });
    const outcome = await askInBackground(jobId, request, signal);
    if (outcome.kind === "lost") throw new JobInterruptedError();
    if (outcome.kind === "cancelled") throw new JobCancelledError();
    if (outcome.kind === "error") {
      addUsage({ responseMs: outcome.responseMs });
      throw new JobRequestError(outcome);
    }
    addUsage({ outputChars: outcome.text.length, responseMs: outcome.responseMs });
    return outcome.text;
  };

  return (task) => runAiTask(task, { setup, complete });
};
