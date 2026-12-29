import type { GlossaryTerm, Idea, Question } from "@/db/rows";
import { resolvedQuestions } from "@/features/ai/idea-context";
import { withoutTechnologySection } from "@/features/technology/technology-decisions";

export const DESCRIPTION_SOURCE = "description";
const QUESTION_PREFIX = "question:";
const GLOSSARY_PREFIX = "glossary:";

export const questionSource = (id: string): string => `${QUESTION_PREFIX}${id}`;

export interface ConsistencyInput {
  readonly idea: Pick<Idea, "descriptionMarkdown">;
  readonly questions: ReadonlyArray<
    Pick<Question, "id" | "title" | "bodyMarkdown" | "status" | "decisionMarkdown">
  >;
  readonly glossary: ReadonlyArray<Pick<GlossaryTerm, "id" | "term" | "definitionMarkdown">>;
}

export interface ConsistencyContext {
  readonly text: string;
  /** Maps the short labels in the text to stored sources. */
  readonly sources: ReadonlyMap<string, string>;
  readonly passages: ReadonlyMap<string, string>;
}

/**
 * Holds only the description, the questions with their decisions, and the
 * glossary. The input type has no comments, so a transcript cannot get in.
 */
export const buildConsistencyContext = ({
  idea,
  questions,
  glossary,
}: ConsistencyInput): ConsistencyContext => {
  // That section repeats the decisions, so a changed one would contradict its own older copy.
  const description = withoutTechnologySection(idea.descriptionMarkdown);
  const sources = new Map([["D", DESCRIPTION_SOURCE]]);
  const passages = new Map([["D", description]]);
  const questionLines = resolvedQuestions(questions).map(
    ({ id, title, decisionMarkdown }, index) => {
      const label = `Q${index + 1}`;
      sources.set(label, questionSource(id));
      passages.set(label, decisionMarkdown ?? "");
      return `[${label}] ${title}\nDecision: ${decisionMarkdown}`;
    },
  );
  const termLines = glossary.map(({ id, term, definitionMarkdown }, index) => {
    const label = `G${index + 1}`;
    sources.set(label, `${GLOSSARY_PREFIX}${id}`);
    passages.set(label, `${term}: ${definitionMarkdown}`);
    return `[${label}] ${term}: ${definitionMarkdown}`;
  });
  return {
    sources,
    passages,
    text: [`[D] Description:\n${description}`, ...questionLines, ...termLines].join("\n\n"),
  };
};

export type ConflictSource =
  | { readonly kind: "description" }
  | { readonly kind: "question"; readonly id: string }
  | { readonly kind: "glossary"; readonly id: string }
  | { readonly kind: "unknown" };

export const parseSource = (source: string): ConflictSource => {
  if (source === DESCRIPTION_SOURCE) return { kind: "description" };
  if (source.startsWith(QUESTION_PREFIX)) {
    return { kind: "question", id: source.slice(QUESTION_PREFIX.length) };
  }
  if (source.startsWith(GLOSSARY_PREFIX)) {
    return { kind: "glossary", id: source.slice(GLOSSARY_PREFIX.length) };
  }
  return { kind: "unknown" };
};
