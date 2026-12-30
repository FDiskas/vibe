import { STAGES, stepKey, type WizardStep } from "./wizard-step";
import type { IdeaFacts } from "./idea-facts";

const LATER_STAGES = ["description", "analysis", "export", "build", "done"] as const;

/** Every step that the user can open now, in order. The last one is the next step to do. */
export const pathTo = (
  next: WizardStep,
  { answered }: Pick<IdeaFacts, "answered">,
): WizardStep[] => {
  const questions = answered.map(({ id }): WizardStep => ({ stage: "questions", questionId: id }));
  if (next.stage === "questions" || next.stage === "conflicts") return [...questions, next];
  const last = LATER_STAGES.indexOf(next.stage);
  return [...questions, ...LATER_STAGES.slice(0, last + 1).map((stage) => ({ stage }))];
};

interface OpenableRows {
  readonly questions: ReadonlyArray<{ readonly id: string; readonly status: string }>;
  readonly conflicts: ReadonlyArray<{ readonly id: string }>;
}

/** Early looks at these stages are allowed. Each of them tells what is still missing. */
const OPEN_EARLY: ReadonlySet<string> = new Set(["description", "analysis", "export", "build"]);

/**
 * A step beside the path that the user opened by hand, for example the decision about a technology
 * or an early export. Null when it does not exist any more.
 */
export const detourOf = (
  key: string | null,
  { questions, conflicts }: OpenableRows,
): WizardStep | null => {
  const [kind, id] = key?.split(":") ?? [];
  if (id === undefined) {
    const stage = STAGES.find((each) => each === kind && OPEN_EARLY.has(each));
    return stage && stage !== "questions" && stage !== "conflicts" ? { stage } : null;
  }
  const isQuestion = questions.some(
    (question) =>
      question.id === id && (question.status === "open" || question.status === "resolved"),
  );
  if (kind === "question" && isQuestion) return { stage: "questions", questionId: id };
  const isConflict = conflicts.some((conflict) => conflict.id === id);
  return kind === "conflict" && isConflict ? { stage: "conflicts", conflictId: id } : null;
};

export interface WizardPosition {
  readonly current: WizardStep;
  readonly previous: WizardStep | null;
  /** The step after the current one, or null on the last one. */
  readonly following: WizardStep | null;
  /** True when the user looks at another step than the next one to do. */
  readonly isReview: boolean;
}

/** Finds the saved step again. When it is gone, for example cancelled, the next step wins. */
export const positionOn = (
  path: ReadonlyArray<WizardStep>,
  savedKey: string | null,
  detour: WizardStep | null = null,
): WizardPosition => {
  const last = path.length - 1;
  const found = path.findIndex((step) => stepKey(step) === savedKey);
  if (found === -1 && detour)
    return { current: detour, previous: path[last] ?? null, following: null, isReview: true };
  const index = found === -1 ? last : found;
  return {
    current: path[index]!,
    previous: path[index - 1] ?? null,
    following: path[index + 1] ?? null,
    isReview: index < last,
  };
};
