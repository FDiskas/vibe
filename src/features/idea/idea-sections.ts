import { INTERNAL_KINDS, type IdeaStatus, type JobKind } from "@/shared/statuses";

/** The way of an idea from the first note to the checked product. */
export const MAIN_SECTIONS = [
  "overview",
  "questions",
  "conflicts",
  "precise",
  "analysis",
  "implementation",
  "verification",
] as const;
/** What is needed only now and then. */
export const EXTRA_SECTIONS = ["glossary", "costs", "tools", "logs"] as const;

export type IdeaSection = (typeof MAIN_SECTIONS)[number] | (typeof EXTRA_SECTIONS)[number];

const SECTION_OF_STATUS: Record<IdeaStatus, IdeaSection> = {
  idea: "overview",
  questions: "questions",
  ready: "precise",
  analyzing: "analysis",
  implementing: "implementation",
  done: "verification",
  cancelled: "overview",
};

/** An open conflict comes first, because it makes the later steps wrong. */
export const firstSection = (status: IdeaStatus, hasConflicts: boolean): IdeaSection =>
  hasConflicts ? "conflicts" : SECTION_OF_STATUS[status];

/** The jobs that show their progress inside a section. */
export const SECTION_JOBS: Partial<Record<IdeaSection, ReadonlyArray<JobKind>>> = {
  overview: ["idea-discussion", "idea-reply"],
  questions: ["question-batch", "question-generation", "question-reply", "suggestion"],
  conflicts: ["consistency"],
  precise: ["precise-description"],
  analysis: ["analysis", "technology"],
  tools: INTERNAL_KINDS,
};
