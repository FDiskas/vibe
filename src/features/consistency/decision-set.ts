import { createIdFromString } from "@evolu/common";
import type { Question } from "@/db/rows";
import { resolvedQuestions, type DecidedQuestion } from "@/features/ai/idea-context";
import { questionSource } from "./conflict-source";

/** The accepted decisions, which are all that a check compares. */
export interface DecisionSet {
  /** Equal versions hold equal decisions, on each device and for each model. */
  readonly version: string;
  /** What the model reads: the text of each decision after its label, and nothing else. */
  readonly text: string;
  /** Maps the short labels in the text to stored sources. */
  readonly sources: ReadonlyMap<string, string>;
  /** The text of the decision of each source. */
  readonly decisions: ReadonlyMap<string, string>;
}

/** Accepted descriptions store this key too, so an earlier confirmation stays valid. */
export const decisionSetVersion = (questions: ReadonlyArray<DecidedQuestion>): string =>
  createIdFromString(
    resolvedQuestions(questions)
      .map(({ id, decisionMarkdown }) => `${id}=${decisionMarkdown}`)
      .toSorted()
      .join("\n"),
  );

/**
 * The version of the decisions about what to build. The description follows only these, because the
 * app writes the accepted technologies into the text by itself.
 */
export const productSetVersion = (
  questions: ReadonlyArray<DecidedQuestion & Partial<Pick<Question, "technologyArea">>>,
): string => decisionSetVersion(questions.filter(({ technologyArea }) => !technologyArea));

/**
 * A title, a question body, the description or a definition is no peer of a decision. The body of a
 * resolution question even repeats the statement that the user rejected.
 */
export const buildDecisionSet = (questions: ReadonlyArray<DecidedQuestion>): DecisionSet => {
  const decided = resolvedQuestions(questions).map(({ id, decisionMarkdown }, index) => ({
    label: `Q${index + 1}`,
    source: questionSource(id),
    decision: (decisionMarkdown ?? "").trim(),
  }));
  return {
    version: decisionSetVersion(questions),
    text: decided.map(({ label, decision }) => `[${label}] ${decision}`).join("\n\n"),
    sources: new Map(decided.map(({ label, source }) => [label, source])),
    decisions: new Map(decided.map(({ source, decision }) => [source, decision])),
  };
};

export const labelsOfQuestions = (
  { sources }: DecisionSet,
  questionIds: ReadonlyArray<string>,
): string[] => {
  const wanted = new Set(questionIds.map(questionSource));
  return [...sources].flatMap(([label, source]) => (wanted.has(source) ? [label] : []));
};
