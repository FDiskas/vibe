import type { IdeaId } from "@/db/schema";
import type { AutomationEvent } from "./triggers";

export interface AutomationSignal {
  /** "inputs-changed" starts nothing new. It only renews the automatic jobs that still run. */
  readonly event: AutomationEvent | "inputs-changed";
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
