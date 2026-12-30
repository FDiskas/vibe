import { z } from "zod";
import type { TechnologyItem } from "@/db/rows";
import { LENGTHS } from "@/features/ai/answer-lengths";
import type { CleanAnswer } from "@/features/ai/run-ai-task";
import { normalizeText } from "@/lib/text";
import { TECHNOLOGY_AREA_LABELS, TECHNOLOGY_AREAS, type TechnologyArea } from "@/shared/statuses";
import { mentions, type TechnologyQuestion } from "./technology-decisions";

const MAX_ALTERNATIVES = 2;

const areaField = z
  .enum(TECHNOLOGY_AREAS)
  .describe(
    "stack: language and framework. runtime: where the code runs. storage-sync: data storage and sync. libraries: one key library. hosting: hosting and deployment shape. external-api: one external service.",
  );
const sourcesField = z
  .array(z.string())
  .describe("Links that a web search returned for versions, limits and prices. Never invent one.");

const namedSchema = z.object({
  area: areaField,
  name: z.string().describe("The name exactly as the idea writes it"),
  finding: z
    .string()
    .describe(
      `Feasibility, limits, licence and maintenance state. For a blocker, the evidence. ${LENGTHS.technologyFinding}`,
    ),
  isBlocker: z.boolean().describe("True only when the product cannot be built with it"),
  replacement: z
    .string()
    .nullable()
    .describe(`Only for a blocker: the option that removes it. ${LENGTHS.technologyChoice}`),
  sources: sourcesField,
});

const recommendedSchema = z.object({
  area: areaField,
  choice: z.string().describe(LENGTHS.technologyChoice),
  alternatives: z
    .array(z.object({ name: z.string(), tradeOff: z.string().describe(LENGTHS.optionTradeOff) }))
    .describe("One or two real alternatives"),
  tradeOff: z.string().describe(LENGTHS.tradeOff),
  sources: sourcesField,
});

export const technologySchema = z.object({
  named: z
    .array(namedSchema)
    .describe("Each technology that the description or a decision names. Empty when none."),
  recommendation: z
    .array(recommendedSchema)
    .describe("One item for each open choice, only in areas where nothing is named or decided"),
});
export type TechnologyAnswer = z.infer<typeof technologySchema>;
export type NamedTechnology = TechnologyAnswer["named"][number];
export type RecommendedTechnology = TechnologyAnswer["recommendation"][number];

export const TECHNOLOGY_RULES = `Rules for technologies:
- First list the technologies that the description or a decision names, and verify each: feasibility for this product, limits, licence and maintenance state.
- Never propose a replacement for a named technology, unless it has a blocker. Then give the evidence and the replacement in its own entry, not in the recommendation.
- A technology that a decision keeps in spite of a known problem is not a blocker again.
- For the areas that nobody decided, recommend a stack, a runtime, storage and sync, key libraries, a hosting shape and external APIs. Leave out an area that this product does not need.
- Judge the options for this product and its decisions, not in general. Prefer few parts.
- Do not repeat a rejected option.
- The recommendation is only a proposal. Never put it in any other field of the answer.`;

/** An idea can use several of these, so one choice does not close the area. */
const SHARED_AREAS: ReadonlySet<TechnologyArea> = new Set(["libraries", "external-api"]);

export interface TechnologyState {
  readonly questions: ReadonlyArray<TechnologyQuestion>;
  readonly items: ReadonlyArray<Pick<TechnologyItem, "area" | "choice" | "status">>;
}

const technologyQuestions = ({ questions }: Pick<TechnologyState, "questions">) =>
  questions.filter(({ technologyArea, status }) => technologyArea && status !== "cancelled");

/** The areas where the user already chose, so that a recommendation would be a replacement. */
export const closedAreas = (
  named: ReadonlyArray<Pick<NamedTechnology, "area" | "name">>,
  state: Pick<TechnologyState, "questions">,
): ReadonlySet<TechnologyArea> => {
  const taken = technologyQuestions(state);
  const isAccepted = ({ area, name }: Pick<NamedTechnology, "area" | "name">): boolean =>
    taken.some(
      ({ technologyArea, decisionMarkdown }) =>
        technologyArea === area && mentions(decisionMarkdown ?? "", name),
    );
  return new Set([
    ...named
      .filter((technology) => !SHARED_AREAS.has(technology.area) || !isAccepted(technology))
      .map(({ area }) => area),
    ...taken.flatMap(({ technologyArea: area }) => (area && !SHARED_AREAS.has(area) ? [area] : [])),
  ]);
};

const problemOf = (
  { area, choice, alternatives, tradeOff }: RecommendedTechnology,
  closed: ReadonlySet<TechnologyArea>,
  state: TechnologyState,
): string | null => {
  if (!choice || !tradeOff || alternatives.length === 0) return "incomplete technology";
  if (closed.has(area)) return "technology for a decided area";
  const isDecided = technologyQuestions(state).some(
    ({ technologyArea, decisionMarkdown }) =>
      technologyArea === area && mentions(decisionMarkdown ?? "", choice),
  );
  if (isDecided) return "technology that is already decided";
  const isRejected = state.items.some(
    (item) =>
      item.status === "rejected" &&
      item.area === area &&
      normalizeText(item.choice) === normalizeText(choice),
  );
  return isRejected ? "rejected technology" : null;
};

const cleanAlternatives = (
  alternatives: RecommendedTechnology["alternatives"],
): RecommendedTechnology["alternatives"] =>
  alternatives
    .map(({ name, tradeOff }) => ({ name: name.trim(), tradeOff: tradeOff.trim() }))
    .filter(({ name }) => name !== "")
    .slice(0, MAX_ALTERNATIVES);

const trimAll = (texts: ReadonlyArray<string>): string[] =>
  texts.map((text) => text.trim()).filter(Boolean);

interface CleanOptions extends TechnologyState {
  /** Without a search no link can be real. */
  readonly hasWebSearch: boolean;
}

/** Keeps the promise of the rules also when the model breaks them. */
export const cleanTechnology = (
  { named, recommendation }: TechnologyAnswer,
  { hasWebSearch, ...state }: CleanOptions,
): CleanAnswer<TechnologyAnswer> => {
  const sourcesOf = ({ sources }: { readonly sources: ReadonlyArray<string> }) =>
    hasWebSearch ? trimAll(sources) : [];
  const verified = named
    .filter(({ name }) => name.trim() !== "")
    .map((technology) => ({ ...technology, sources: sourcesOf(technology) }));
  const closed = closedAreas(verified, state);
  const kept: RecommendedTechnology[] = [];
  const dropped: string[] = [];
  for (const raw of recommendation) {
    const item = {
      ...raw,
      choice: raw.choice.trim(),
      tradeOff: raw.tradeOff.trim(),
      alternatives: cleanAlternatives(raw.alternatives),
      sources: sourcesOf(raw),
    };
    const problem = problemOf(item, closed, state);
    if (problem) dropped.push(`${problem}: ${item.choice}`);
    else kept.push(item);
  }
  return { value: { named: verified, recommendation: kept }, dropped };
};

export const listLines = (lines: ReadonlyArray<string>): string =>
  lines.map((line) => `- ${line}`).join("\n");

const describeNamed = ({ area, name, finding, sources }: NamedTechnology): string =>
  [
    `**${name.trim()}** (${TECHNOLOGY_AREA_LABELS[area]}): ${finding.trim()}`,
    ...(sources.length > 0 ? [`Šaltiniai: ${sources.join(", ")}`] : []),
  ].join(" ");

/** The columns of the analysis report that hold the check of the named technologies. */
export const toReportColumns = ({ named }: Pick<TechnologyAnswer, "named">) => {
  const blocked = named.filter(({ isBlocker }) => isBlocker);
  const usable = named.filter(({ isBlocker }) => !isBlocker);
  return {
    technologyMarkdown: usable.length > 0 ? listLines(usable.map(describeNamed)) : null,
    technologyBlockersMarkdown: blocked.length > 0 ? listLines(blocked.map(describeNamed)) : null,
    namedTechnologies: named.map(({ name }) => name.trim()).join("\n"),
  };
};
