import type { AnalysisReport, Idea, Question } from "@/db/rows";
import { comparePositions } from "@/db/values";
import { resolvedQuestions } from "@/features/ai/idea-context";
import { normalizeText } from "@/lib/text";
import { TECHNOLOGY_AREA_LABELS, TECHNOLOGY_AREAS } from "@/shared/statuses";

export type TechnologyQuestion = Pick<
  Question,
  "id" | "title" | "bodyMarkdown" | "status" | "decisionMarkdown" | "technologyArea" | "position"
> &
  Partial<Pick<Question, "decisionRole">>;

/** Only the app writes a section with this heading, so the app can also replace it. */
export const TECHNOLOGY_HEADING = "Pasirinktos technologijos";
const SECTION_START = `## ${TECHNOLOGY_HEADING}`;
const NEXT_SECTION = /^#{1,2}\s/;
const CODE_FENCE = /^\s*(?:```|~~~)/;

/** The accepted decisions about how to build the product, in the order of the areas. */
export const technologyDecisions = <Q extends TechnologyQuestion>(
  questions: ReadonlyArray<Q>,
): Q[] => {
  const decided = resolvedQuestions(questions).toSorted(comparePositions);
  return TECHNOLOGY_AREAS.flatMap((area) =>
    decided.filter(({ technologyArea }) => technologyArea === area),
  );
};

export const productDecisions = <Q extends TechnologyQuestion>(questions: ReadonlyArray<Q>): Q[] =>
  resolvedQuestions(questions).filter(({ technologyArea }) => !technologyArea);

export const listTechnologyDecisions = (questions: ReadonlyArray<TechnologyQuestion>): string =>
  technologyDecisions(questions)
    .map(({ technologyArea, title, decisionMarkdown }) => {
      const label = technologyArea ? TECHNOLOGY_AREA_LABELS[technologyArea] : title;
      // The indent keeps every line of a long decision inside its list item.
      return `- **${label}** – ${(decisionMarkdown ?? "").trim().replaceAll("\n", "\n  ")}`;
    })
    .join("\n");

export const withoutTechnologySection = (markdown: string): string => {
  const kept: string[] = [];
  let isInCode = false;
  let isInSection = false;
  for (const line of markdown.split("\n")) {
    if (!isInCode && NEXT_SECTION.test(line)) isInSection = line.trim() === SECTION_START;
    if (CODE_FENCE.test(line)) isInCode = !isInCode;
    if (!isInSection) kept.push(line);
  }
  return kept.length === markdown.split("\n").length ? markdown : kept.join("\n").trim();
};

/** The text always names exactly the technologies that are accepted now. */
export const withTechnologySection = (
  markdown: string,
  questions: ReadonlyArray<TechnologyQuestion>,
): string => {
  const decisions = listTechnologyDecisions(questions);
  return [withoutTechnologySection(markdown), decisions && `${SECTION_START}\n\n${decisions}`]
    .filter(Boolean)
    .join("\n\n");
};

/** Names are compared from the start of a word, because Lithuanian changes the end of it. */
export const mentions = (text: string, name: string): boolean => {
  const wanted = normalizeText(name);
  return wanted !== "" && ` ${normalizeText(text)}`.includes(` ${wanted}`);
};

interface ChosenInput {
  readonly idea: Pick<Idea, "descriptionMarkdown">;
  readonly questions: ReadonlyArray<TechnologyQuestion>;
  readonly reports: ReadonlyArray<Pick<AnalysisReport, "namedTechnologies">>;
}

/** True after an accepted technology decision, or when the analysis found a named technology. */
export const isTechnologyChosen = ({ idea, questions, reports }: ChosenInput): boolean => {
  if (technologyDecisions(questions).length > 0) return true;
  const named = reports.findLast(({ namedTechnologies }) => namedTechnologies !== null);
  const text = [
    idea.descriptionMarkdown,
    ...resolvedQuestions(questions).map(({ decisionMarkdown }) => decisionMarkdown),
  ].join("\n");
  return named?.namedTechnologies?.split("\n").some((name) => mentions(text, name)) ?? false;
};
