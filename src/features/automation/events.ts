import type { IdeaId } from "@/db/schema";
import type { AutomationEvent } from "./triggers";

/**
 * What happened to an idea, without a job of its own. The pipeline then looks at the idea again and
 * finds its next step. "idea-opened" starts no job, because nobody asked for one.
 */
export type ProgressEvent =
  "inputs-changed" | "question-closed" | "question-postponed" | "job-finished" | "idea-opened";

export interface AutomationSignal {
  readonly event: AutomationEvent | ProgressEvent;
  readonly ideaId: IdeaId;
  readonly targetId?: string | null;
}

type Listener = (signal: AutomationSignal) => void;
const listeners = new Set<Listener>();

/** Stores tell what the user did. They do not know which jobs follow, or if any do. */
export const announce = (signal: AutomationSignal): void => {
  for (const listener of listeners) listener(signal);
};

export const listenToEvents = (listener: Listener): (() => void) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};
