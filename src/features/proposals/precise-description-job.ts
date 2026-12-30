import { z } from "zod";
import { loadIdeaRows } from "@/db/queries";
import { buildIdeaContext } from "@/features/ai/idea-context";
import { loadIdea } from "@/features/board/idea-store";
import { buildDecisionSet, decisionSetVersion } from "@/features/consistency/decision-set";
import type { JobHandler } from "@/features/jobs/job-runner";
import {
  listTechnologyDecisions,
  productDecisions,
  withoutTechnologySection,
  withTechnologySection,
} from "@/features/technology/technology-decisions";
import { offerProposal } from "./proposal-store";
import { withoutSupersededStatements } from "./superseded-statements";

export const SELF_CONTAINED_RULES = `The text must stand alone:
- Describe the product, its behaviour and its edge cases. A stranger must be able to build it.
- Do not refer to a discussion, questions, decisions, "option A" or anything "above".
- Do not list questions, answers or decisions. Work them into the description.
- Do not add instructions for the implementer, coding rules or a glossary.
- Do not add a title. Start with the content and use level 2 headings.`;

const TECHNOLOGY_RULE =
  "The app adds the technology decisions to the text itself. Do not write about them, but drop what contradicts them.";

const preciseSchema = z.object({
  description: z.string().describe("The full new description in Markdown"),
});

export const preparePreciseDescription: JobHandler = async ({ db, ideaId, ask }) => {
  const [idea, questions, glossary, conflicts] = await Promise.all([
    loadIdea(db, ideaId),
    loadIdeaRows(db, "question", ideaId),
    loadIdeaRows(db, "glossaryTerm", ideaId),
    loadIdeaRows(db, "conflict", ideaId),
  ]);
  if (!idea) return;
  const technologies = listTechnologyDecisions(questions);
  const product = {
    title: idea.title,
    descriptionMarkdown: withoutSupersededStatements(
      withoutTechnologySection(idea.descriptionMarkdown),
      conflicts,
      [...buildDecisionSet(questions).decisions.values()],
    ),
  };
  const { description } = await ask({
    name: "precise_description",
    schema: preciseSchema,
    instructions: `Write one precise and complete product description from the current description and all decisions. A decision always wins over the description: drop every part of the description that contradicts it. Keep all facts that still hold. Do not invent features.${technologies ? ` ${TECHNOLOGY_RULE}` : ""}\n\n${SELF_CONTAINED_RULES}`,
    context: [
      buildIdeaContext({ idea: product, questions: productDecisions(questions), glossary }),
      ...(technologies ? [`## Technology decisions\n\n${technologies}`] : []),
    ].join("\n\n"),
  });
  await offerProposal(db, ideaId, {
    kind: "precise",
    bodyMarkdown: withTechnologySection(description.trim(), questions),
    decisionsKey: decisionSetVersion(questions),
  });
};
