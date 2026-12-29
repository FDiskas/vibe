import { loadIdeaRows } from "@/db/queries";
import { loadAnalysisInput, searchRule } from "@/features/analysis/analysis-context";
import type { JobHandler } from "@/features/jobs/job-runner";
import {
  cleanTechnology,
  TECHNOLOGY_RULES,
  technologySchema,
  toReportColumns,
} from "./technology-answer";
import { applyTechnology } from "./technology-store";

/** Another variant of the recommendation, without a new analysis of the product. */
export const recommendTechnology: JobHandler = async ({ db, ideaId, ask, setup }) => {
  const input = await loadAnalysisInput(db, ideaId);
  if (!input) return;
  const { questions, items, proposed, context } = input;
  const { webSearch: hasWebSearch } = setup.capabilities;
  const technology = await ask({
    name: "technology_recommendation",
    schema: technologySchema,
    webSearch: true,
    instructions: [
      "Recommend how to build the product that the export describes. Where options were already proposed, give another variant that is really different, and say in the trade-off what it gains and loses.",
      TECHNOLOGY_RULES,
      searchRule(hasWebSearch),
    ].join("\n\n"),
    context: proposed ? `${context}\n\n# Already proposed\n\n${proposed}` : context,
    clean: (answer) => cleanTechnology(answer, { questions, items, hasWebSearch }),
  });
  const report = (await loadIdeaRows(db, "analysisReport", ideaId)).at(-1);
  if (report) db.update("analysisReport", { id: report.id, ...toReportColumns(technology) });
  await applyTechnology(db, ideaId, technology);
  return { found: technology.recommendation.length };
};
