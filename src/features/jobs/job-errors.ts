import type { JobLog } from "@/db/rows";
import { describeError } from "@/lib/api";
import { sanitizeSecrets } from "@/shared/sanitize";
import { INTERRUPTED_NOTE } from "./job-note";

export class JobStuckError extends Error {
  override readonly name = "JobStuckError";
  override readonly message = "The job took longer than five minutes and was stopped.";
}

export class JobCancelledError extends Error {
  override readonly name = "JobCancelledError";
  override readonly message = "The user stopped the job.";
}

/** An automatic job gives way when the user leaves the tab. It starts again after the return. */
export class JobPausedError extends Error {
  override readonly name = "JobPausedError";
  override readonly message = "The tab is hidden, so the automatic job waits.";
}

export class JobInterruptedError extends Error {
  override readonly name = "JobInterruptedError";
  override readonly message = "The browser stopped the background work before the answer arrived.";
}

/** A failed AI call with the original name and message from the provider. */
export class JobRequestError extends Error {
  constructor({ name, message }: { readonly name: string; readonly message: string }) {
    super(message);
    this.name = name;
  }
}

type JobFailure = Pick<JobLog, "status"> &
  Partial<Pick<JobLog, "note" | "errorName" | "errorMessage">>;

/** What the log keeps about a job that did not finish. */
export const toJobFailure = (error: unknown, secret: string): JobFailure => {
  if (error instanceof JobCancelledError) return { status: "cancelled" };
  const { name, message } = describeError(error);
  const details = { errorName: name, errorMessage: sanitizeSecrets(message, [secret]) };
  if (error instanceof JobInterruptedError) {
    return { status: "stuck", note: INTERRUPTED_NOTE, ...details };
  }
  return { status: error instanceof JobStuckError ? "stuck" : "failed", ...details };
};
