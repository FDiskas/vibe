import { z } from "zod";
import { loadIdeaRows } from "@/db/queries";
import { toFlag } from "@/db/values";
import { LENGTHS } from "@/features/ai/answer-lengths";
import { resolvedQuestions } from "@/features/ai/idea-context";
import { isIdeaImage } from "@/features/attachments/attachment-store";
import { loadIdea } from "@/features/board/idea-store";
import { moveIdeaToStatus } from "@/features/board/idea-store";
import { buildExport } from "@/features/export/build-export";
import type { JobHandler } from "@/features/jobs/job-runner";
import { SELF_CONTAINED_RULES } from "@/features/proposals/precise-description-job";
import { offerProposal } from "@/features/proposals/proposal-store";
import { normalizeText } from "@/lib/text";

const analysisSchema = z.object({
  report: z
    .string()
    .describe(
      `Feasibility, external limits and prices, key requirements, and a review of the text. ${LENGTHS.report}`,
    ),
  blockers: z
    .array(z.string().describe(LENGTHS.listItem))
    .describe("Problems that stop the implementation. Empty when none."),
  missingFromDescription: z
    .array(z.string().describe(LENGTHS.listItem))
    .describe("Facts from the decisions that the description does not contain"),
  correctedDescription: z
    .string()
    .nullable()
    .describe("The full corrected description, or null when it needs no correction"),
});
type Analysis = z.infer<typeof analysisSchema>;

export const NO_SEARCH_NOTE =
  "**Paieška internete nebuvo atlikta**, nes pasirinktas modelis jos neturi. Išvados remiasi tik tekstu, todėl kainas ir išorinių paslaugų ribas patikrinkite patys.";

const toList = (items: ReadonlyArray<string>): string =>
  items.map((item) => `- ${item}`).join("\n");

export const buildReport = (
  { report, missingFromDescription }: Pick<Analysis, "report" | "missingFromDescription">,
  hasWebSearch: boolean,
): string =>
  [
    ...(hasWebSearch ? [] : [NO_SEARCH_NOTE]),
    report.trim(),
    ...(missingFromDescription.length > 0
      ? [`## Trūksta aprašyme\n\n${toList(missingFromDescription)}`]
      : []),
  ].join("\n\n");

export const analyzeIdea: JobHandler = async ({ db, ideaId, ask, setup }) => {
  const [idea, questions, glossary, attachments] = await Promise.all([
    loadIdea(db, ideaId),
    loadIdeaRows(db, "question", ideaId),
    loadIdeaRows(db, "glossaryTerm", ideaId),
    loadIdeaRows(db, "attachment", ideaId),
  ]);
  if (!idea) return;
  const { webSearch } = setup.capabilities;
  const decisions = resolvedQuestions(questions).map(
    ({ title, decisionMarkdown }) => `${title}: ${decisionMarkdown}`,
  );

  const analysis = await ask({
    name: "feasibility_analysis",
    schema: analysisSchema,
    webSearch: true,
    instructions: [
      "Read the export as a stranger who must build the product. Check feasibility, blockers, limits and prices of external services, and the plans or keys that are needed. Flag wording that is unclear without a discussion.",
      webSearch
        ? "Search the web for facts and give the source links."
        : "You cannot search the web. Say so where a fact needs checking.",
      "Never invent a search result, a price or a limit. Compare the export with every decision and report what is missing.",
      `Rules for the corrected description:\n${SELF_CONTAINED_RULES}`,
    ].join("\n\n"),
    context: `# Export\n\n${buildExport({ idea, glossary, images: attachments.filter(isIdeaImage) })}\n\n# Decisions\n\n${toList(decisions) || "(none)"}`,
  });

  db.insert("analysisReport", {
    ideaId,
    reportMarkdown: buildReport(analysis, webSearch),
    blockersMarkdown: analysis.blockers.length > 0 ? toList(analysis.blockers) : null,
    webSearchEnabled: toFlag(webSearch),
  });
  const corrected = analysis.correctedDescription?.trim();
  if (corrected && normalizeText(corrected) !== normalizeText(idea.descriptionMarkdown)) {
    await offerProposal(db, ideaId, {
      kind: "export",
      bodyMarkdown: corrected,
    });
  }
  const current = await loadIdea(db, ideaId);
  if (analysis.blockers.length > 0 && current?.status === "analyzing") {
    await moveIdeaToStatus(db, ideaId, "questions");
  }
};
