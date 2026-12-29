import { z } from "zod";
import { toFlag } from "@/db/values";
import { LENGTHS } from "@/features/ai/answer-lengths";
import type { CleanAnswer } from "@/features/ai/run-ai-task";
import type { JobHandler } from "@/features/jobs/job-runner";
import { SELF_CONTAINED_RULES } from "@/features/proposals/precise-description-job";
import { offerProposal } from "@/features/proposals/proposal-store";
import { suggestQuestions } from "@/features/questions/question-store";
import {
  cleanTechnology,
  listLines,
  TECHNOLOGY_RULES,
  technologySchema,
  toReportColumns,
  type RecommendedTechnology,
} from "@/features/technology/technology-answer";
import { mentions, withTechnologySection } from "@/features/technology/technology-decisions";
import { applyTechnology } from "@/features/technology/technology-store";
import { normalizeText, shortenText } from "@/lib/text";
import { loadAnalysisInput, searchRule } from "./analysis-context";

const analysisSchema = z.object({
  report: z
    .string()
    .describe(
      `Feasibility, external limits and prices, key requirements, and a review of the text. No technology recommendation. ${LENGTHS.report}`,
    ),
  blockers: z
    .array(z.string().describe(LENGTHS.listItem))
    .describe(
      "Problems of the product that stop the implementation, without the blockers of named technologies. Empty when none.",
    ),
  missingFromDescription: z
    .array(z.string().describe(LENGTHS.listItem))
    .describe("Facts from the decisions that the description does not contain"),
  correctedDescription: z
    .string()
    .nullable()
    .describe("The full corrected description, or null when it needs no correction"),
  technology: technologySchema,
});
type Analysis = z.infer<typeof analysisSchema>;

export const NO_SEARCH_NOTE =
  "**Paieška internete nebuvo atlikta**, nes pasirinktas modelis jos neturi. Išvados remiasi tik tekstu, todėl kainas ir išorinių paslaugų ribas patikrinkite patys.";

export const buildReport = (
  { report, missingFromDescription }: Pick<Analysis, "report" | "missingFromDescription">,
  hasWebSearch: boolean,
): string =>
  [
    ...(hasWebSearch ? [] : [NO_SEARCH_NOTE]),
    report.trim(),
    ...(missingFromDescription.length > 0
      ? [`## Trūksta aprašyme\n\n${listLines(missingFromDescription)}`]
      : []),
  ].join("\n\n");

/** A correction that already uses a proposed technology would put it into the export unasked. */
export const cleanCorrection = (
  corrected: string | null,
  exported: string,
  recommendation: ReadonlyArray<Pick<RecommendedTechnology, "choice">>,
): CleanAnswer<string | null> => {
  const leaked = recommendation.filter(
    ({ choice }) => corrected && mentions(corrected, choice) && !mentions(exported, choice),
  );
  return leaked.length === 0
    ? { value: corrected, dropped: [] }
    : {
        value: null,
        dropped: leaked.map(({ choice }) => `correction with a proposed technology: ${choice}`),
      };
};

const BLOCKER_TITLE_CHARS = 90;

const toBlockerQuestion = (blocker: string) => ({
  title: `Kaip išspręsti kliūtį: ${shortenText(blocker.trim(), BLOCKER_TITLE_CHARS)}`,
  bodyMarkdown: blocker.trim(),
});

export const analyzeIdea: JobHandler = async ({ db, ideaId, ask, setup }) => {
  const input = await loadAnalysisInput(db, ideaId);
  if (!input) return;
  const { idea, questions, items, exported, context } = input;
  const { webSearch: hasWebSearch } = setup.capabilities;

  const analysis = await ask({
    name: "feasibility_analysis",
    schema: analysisSchema,
    webSearch: true,
    instructions: [
      "Read the export as a stranger who must build the product. First check feasibility, blockers, limits and prices of external services, and the plans or keys that are needed. Flag wording that is unclear without a discussion. Then verify or recommend the technologies.",
      searchRule(hasWebSearch),
      "Compare the export with every decision and report what is missing.",
      TECHNOLOGY_RULES,
      `Rules for the corrected description:\n${SELF_CONTAINED_RULES}`,
    ].join("\n\n"),
    context,
    clean: (answer) => {
      const technology = cleanTechnology(answer.technology, { questions, items, hasWebSearch });
      const correction = cleanCorrection(
        answer.correctedDescription,
        exported,
        answer.technology.recommendation,
      );
      return {
        value: {
          ...answer,
          technology: technology.value,
          correctedDescription: correction.value,
        },
        dropped: [...technology.dropped, ...correction.dropped],
      };
    },
  });

  db.insert("analysisReport", {
    ideaId,
    reportMarkdown: buildReport(analysis, hasWebSearch),
    blockersMarkdown: analysis.blockers.length > 0 ? listLines(analysis.blockers) : null,
    webSearchEnabled: toFlag(hasWebSearch),
    ...toReportColumns(analysis.technology),
  });
  const toCurrent = (text: string): string => withTechnologySection(text.trim(), questions);
  const corrected =
    analysis.correctedDescription?.trim() && toCurrent(analysis.correctedDescription);
  if (corrected && normalizeText(corrected) !== normalizeText(toCurrent(idea.descriptionMarkdown)))
    await offerProposal(db, ideaId, { kind: "export", bodyMarkdown: corrected });
  await applyTechnology(db, ideaId, analysis.technology);
  await suggestQuestions(db, ideaId, analysis.blockers.map(toBlockerQuestion));
};
