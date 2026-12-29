import type { IdeaStatus } from "@/shared/statuses";

export const IDEA_SECTIONS = [
  "conflicts",
  "description",
  "discussion",
  "questions",
  "precise",
  "glossary",
  "analysis",
  "implementation",
  "verification",
  "tools",
  "logs",
] as const;
export type IdeaSection = (typeof IDEA_SECTIONS)[number];

/** What matters in each status. These sections come first and start open. */
const RELEVANT_SECTIONS: Record<IdeaStatus, ReadonlyArray<IdeaSection>> = {
  idea: ["description", "discussion"],
  questions: ["questions"],
  ready: ["precise", "description"],
  analyzing: ["analysis"],
  implementing: ["implementation", "description"],
  done: ["verification", "implementation"],
  cancelled: ["description"],
};

export const openSections = (status: IdeaStatus, hasConflicts: boolean): IdeaSection[] => [
  ...(hasConflicts ? (["conflicts"] as const) : []),
  ...RELEVANT_SECTIONS[status],
];

export const orderSections = (status: IdeaStatus, hasConflicts: boolean): IdeaSection[] => {
  const first = openSections(status, hasConflicts);
  return [...first, ...IDEA_SECTIONS.filter((section) => !first.includes(section))];
};
