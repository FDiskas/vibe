import { createContext, useContext, useMemo } from "react";
import { LOCAL_KEYS } from "@/lib/local-keys";
import { useLocalValue, writeLocal } from "@/lib/local-store";
import { isJobUnfinished } from "@/features/jobs/job-view";
import { useNow } from "@/lib/use-now";
import type { IdeaScreenRows } from "@/features/idea/use-idea-rows";
import { factsOf, type IdeaFacts } from "./idea-facts";
import type { IdeaActions } from "@/features/board/use-idea-actions";
import { detourOf, pathTo, positionOn, type WizardPosition } from "./wizard-path";
import { nextStepOf, stepKey, type WizardStep } from "./wizard-step";

export interface Wizard extends WizardPosition {
  readonly rows: IdeaScreenRows;
  readonly facts: IdeaFacts;
  readonly next: WizardStep;
  readonly path: ReadonlyArray<WizardStep>;
  readonly goTo: (step: WizardStep) => void;
  /** Opens the step after the current one. */
  readonly goOn: () => void;
  /** Goes to the most useful step, wherever a change of this one led. */
  readonly goToNext: () => void;
  /** Keeps this step on the screen, although what the user does here finishes it. */
  readonly stay: () => void;
  /** Shows the thread where the user talks with Amber. */
  readonly openDiscussion: () => void;
  readonly actions: IdeaActions;
}

/**
 * Where the user is. The rows tell the next step, so nothing has to be saved for it. Only a step
 * that the user went back to is kept on this device, and a reopened idea shows it again.
 */
export const useWizardState = (
  rows: IdeaScreenRows,
  { openDiscussion, actions }: Pick<Wizard, "openDiscussion" | "actions">,
): Wizard => {
  const key = `${LOCAL_KEYS.wizardStepPrefix}${rows.idea.id}`;
  const savedKey = useLocalValue(key);
  const now = useNow(rows.jobs.some(isJobUnfinished));
  const facts = useMemo(() => factsOf(rows, now), [rows, now]);
  const next = nextStepOf(rows.idea, facts);
  const path = pathTo(next, facts);
  const position = positionOn(
    path,
    savedKey,
    detourOf(savedKey, { questions: rows.questions, conflicts: facts.conflicts }),
  );
  const goTo = (step: WizardStep): void =>
    writeLocal(key, stepKey(step) === stepKey(next) ? null : stepKey(step));
  return {
    ...position,
    rows,
    facts,
    next,
    path,
    goTo,
    goOn: () => goTo(position.following ?? next),
    goToNext: () => writeLocal(key, null),
    stay: () => writeLocal(key, stepKey(position.current)),
    openDiscussion,
    actions,
  };
};

export const WizardContext = createContext<Wizard | null>(null);

export const useWizard = (): Wizard => {
  const wizard = useContext(WizardContext);
  if (!wizard) throw new Error("A wizard step stands outside of the wizard.");
  return wizard;
};
