import type { JobKind } from "@/shared/statuses";

export const TRIGGERS = ["manual", "auto", "off"] as const;
export type Trigger = (typeof TRIGGERS)[number];

export const TRIGGER_LABELS: Record<Trigger, string> = {
  manual: "Rankinis",
  auto: "Automatinis",
  off: "Išjungtas",
};

export type AutomationEvent =
  "decision-saved" | "idea-created" | "idea-message" | "question-message";

interface AutomaticKind {
  readonly event: AutomationEvent;
  /** Several events within this time start one run. */
  readonly debounceMs: number;
}

const DECISION_DEBOUNCE_MS = 10_000;

/** The jobs that an event can start. Every other job starts only with a button. */
const AUTOMATIC_KINDS: Partial<Record<JobKind, AutomaticKind>> = {
  embeddings: { event: "decision-saved", debounceMs: 0 },
  glossary: { event: "decision-saved", debounceMs: DECISION_DEBOUNCE_MS },
  summary: { event: "decision-saved", debounceMs: DECISION_DEBOUNCE_MS },
  "pre-check": { event: "decision-saved", debounceMs: DECISION_DEBOUNCE_MS },
  title: { event: "idea-created", debounceMs: 0 },
  topics: { event: "idea-created", debounceMs: 0 },
  "idea-reply": { event: "idea-message", debounceMs: 0 },
  "question-reply": { event: "question-message", debounceMs: 0 },
};

export const canBeAutomatic = (kind: JobKind): boolean => kind in AUTOMATIC_KINDS;

export const debounceOf = (kind: JobKind): number => AUTOMATIC_KINDS[kind]?.debounceMs ?? 0;

export const kindsOf = (event: AutomationEvent): JobKind[] =>
  (Object.keys(AUTOMATIC_KINDS) as JobKind[]).filter(
    (kind) => AUTOMATIC_KINDS[kind]?.event === event,
  );

export const triggerOf = (kind: JobKind, triggers: Readonly<Record<string, Trigger>>): Trigger => {
  const chosen = triggers[kind];
  if (chosen === "auto" && !canBeAutomatic(kind)) return "manual";
  return chosen ?? (canBeAutomatic(kind) ? "auto" : "manual");
};
