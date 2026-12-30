import type { Idea } from "@/db/rows";
import { needsAnalysis, needsDescription, type IdeaFacts } from "./idea-facts";

export const STAGES = [
  "questions",
  "conflicts",
  "description",
  "analysis",
  "export",
  "build",
  "done",
] as const;
export type Stage = (typeof STAGES)[number];

export const STAGE_LABELS: Record<Stage, string> = {
  questions: "Klausimai",
  conflicts: "Prieštaravimai",
  description: "Aprašymas",
  analysis: "Analizė",
  export: "Eksportas",
  build: "Įgyvendinimas",
  done: "Baigta",
};

/** One screen of the wizard. The key names it on this device, so that it can resume there. */
export type WizardStep =
  | { readonly stage: "questions"; readonly questionId: string }
  /** No question waits: Amber looks for the next one, or the user decides how to go on. */
  | { readonly stage: "questions"; readonly questionId: null }
  | { readonly stage: "conflicts"; readonly conflictId: string }
  | { readonly stage: Exclude<Stage, "questions" | "conflicts"> };

export const stepKey = (step: WizardStep): string => {
  if (step.stage === "questions")
    return step.questionId ? `question:${step.questionId}` : "questions";
  return step.stage === "conflicts" ? `conflict:${step.conflictId}` : step.stage;
};

type StepIdea = Pick<Idea, "status" | "isArchived">;

/** The single most useful next step. It comes from the rows alone, so each device finds the same. */
export const nextStepOf = ({ status }: StepIdea, facts: IdeaFacts): WizardStep => {
  if (status === "done") return { stage: "done" };
  const [waiting] = facts.waiting;
  if (waiting) return { stage: "questions", questionId: waiting.id };
  if (facts.search === "active") return { stage: "questions", questionId: null };
  const [postponed] = facts.postponed;
  if (postponed) return { stage: "questions", questionId: postponed.id };
  if (status !== "ready") return { stage: "questions", questionId: null };
  const [conflict] = facts.conflicts;
  if (conflict) return { stage: "conflicts", conflictId: conflict.id };
  if (needsDescription(facts)) return { stage: "description" };
  if (needsAnalysis(facts) || facts.analysis === "unreviewed") return { stage: "analysis" };
  return { stage: facts.isExported ? "build" : "export" };
};
