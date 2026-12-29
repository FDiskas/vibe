import type { Db } from "@/db/evolu";
import { loadIdeaRows } from "@/db/queries";
import type { AnalysisReport } from "@/db/rows";
import type { IdeaId } from "@/db/schema";
import { resolvedQuestions } from "@/features/ai/idea-context";
import { isIdeaImage } from "@/features/attachments/attachment-store";
import { loadIdea } from "@/features/board/idea-store";
import { buildExport } from "@/features/export/build-export";
import { listLines } from "@/features/technology/technology-answer";
import { TECHNOLOGY_AREA_LABELS } from "@/shared/statuses";

export const searchRule = (hasWebSearch: boolean): string =>
  `${
    hasWebSearch
      ? "Search the web for facts and give the source links."
      : "You cannot search the web. Say so where a fact needs checking."
  } Never invent a search result, a version, a price or a limit.`;

/** What the analysis and the technology recommendation read: the export and every decision. */
export const loadAnalysisInput = async (db: Db, ideaId: IdeaId) => {
  const [idea, questions, glossary, attachments, items] = await Promise.all([
    loadIdea(db, ideaId),
    loadIdeaRows(db, "question", ideaId),
    loadIdeaRows(db, "glossaryTerm", ideaId),
    loadIdeaRows(db, "attachment", ideaId),
    loadIdeaRows(db, "technologyItem", ideaId),
  ]);
  if (!idea) return null;
  const exported = buildExport({
    idea,
    questions,
    glossary,
    images: attachments.filter(isIdeaImage),
  });
  const decisions = resolvedQuestions(questions).map(
    ({ title, decisionMarkdown }) => `${title}: ${decisionMarkdown}`,
  );
  const describeItems = (statuses: ReadonlyArray<(typeof items)[number]["status"]>): string =>
    listLines(
      items
        .filter(({ status }) => statuses.includes(status))
        .map(({ area, choice }) => `${TECHNOLOGY_AREA_LABELS[area]}: ${choice}`),
    );
  const rejected = describeItems(["rejected"]);
  return {
    idea,
    questions,
    items,
    exported,
    proposed: describeItems(["pending", "replaced"]),
    context: [
      `# Export\n\n${exported}`,
      `# Decisions\n\n${listLines(decisions) || "(none)"}`,
      ...(rejected ? [`# Rejected technologies\n\n${rejected}`] : []),
    ].join("\n\n"),
  };
};

/** The product and technology problems of a report, for the questions that must solve them. */
export const describeBlockers = (
  report: Pick<AnalysisReport, "blockersMarkdown" | "technologyBlockersMarkdown"> | undefined,
): string =>
  [report?.blockersMarkdown, report?.technologyBlockersMarkdown].filter(Boolean).join("\n");
