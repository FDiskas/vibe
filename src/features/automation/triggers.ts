import type { JobKind } from "@/shared/statuses";

export const TRIGGERS = ["manual", "auto", "off"] as const;
export type Trigger = (typeof TRIGGERS)[number];

export const TRIGGER_LABELS: Record<Trigger, string> = {
  manual: "Rankinis",
  auto: "Automatinis",
  off: "Išjungtas",
};

export type AutomationEvent =
  "decision-saved" | "idea-created" | "idea-message" | "images-changed" | "question-message";

interface AutomaticKind {
  /** Null when the state of the idea starts the job, see `pipelineJobs`. */
  readonly event: AutomationEvent | null;
  /** Several events within this time start one run. */
  readonly debounceMs: number;
  /** True for work that is worth no money, so it starts only on a local model. */
  readonly isLocalOnly?: boolean;
}

const DECISION_DEBOUNCE_MS = 10_000;
/** A check of each single answer would cost more than one check of several answers. */
const CHECK_DEBOUNCE_MS = 30_000;
/** Several images are often added one after the other. */
const IMAGES_DEBOUNCE_MS = 5_000;

const fromIdeaState = { event: null, debounceMs: 0 } as const;

/** The jobs that can start by themselves. Every other job starts only with a button. */
const AUTOMATIC_KINDS: Partial<Record<JobKind, AutomaticKind>> = {
  embeddings: { event: "decision-saved", debounceMs: 0, isLocalOnly: true },
  glossary: { event: "decision-saved", debounceMs: DECISION_DEBOUNCE_MS },
  summary: { event: "decision-saved", debounceMs: DECISION_DEBOUNCE_MS },
  title: { event: "idea-created", debounceMs: 0 },
  topics: { event: "idea-created", debounceMs: 0, isLocalOnly: true },
  "image-description": {
    event: "images-changed",
    debounceMs: IMAGES_DEBOUNCE_MS,
    isLocalOnly: true,
  },
  "idea-reply": { event: "idea-message", debounceMs: 0 },
  "question-reply": { event: "question-message", debounceMs: 0 },
  "question-generation": fromIdeaState,
  suggestion: fromIdeaState,
  consistency: { event: null, debounceMs: CHECK_DEBOUNCE_MS },
  "precise-description": fromIdeaState,
  analysis: fromIdeaState,
};

export const canBeAutomatic = (kind: JobKind): boolean => kind in AUTOMATIC_KINDS;

export const isLocalOnly = (kind: JobKind): boolean => AUTOMATIC_KINDS[kind]?.isLocalOnly ?? false;

export const debounceOf = (kind: JobKind): number => AUTOMATIC_KINDS[kind]?.debounceMs ?? 0;

/** False for a job that the state of the idea starts. */
export const hasEvent = (kind: JobKind): boolean => Boolean(AUTOMATIC_KINDS[kind]?.event);

/** The notes about images read no text, and no other job reads the images themselves. */
export const isOutdatedBy = (kind: JobKind, event: string): boolean =>
  (kind === "image-description") === (event === "images-changed");

export const kindsOf = (event: string): JobKind[] =>
  (Object.keys(AUTOMATIC_KINDS) as JobKind[]).filter(
    (kind) => AUTOMATIC_KINDS[kind]?.event === event,
  );

export const triggerOf = (kind: JobKind, triggers: Readonly<Record<string, Trigger>>): Trigger => {
  const chosen = triggers[kind];
  if (chosen === "auto" && !canBeAutomatic(kind)) return "manual";
  return chosen ?? (canBeAutomatic(kind) ? "auto" : "manual");
};
