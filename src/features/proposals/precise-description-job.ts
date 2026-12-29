import { z } from "zod";
import { loadIdeaRows } from "@/db/queries";
import { buildIdeaContext } from "@/features/ai/idea-context";
import { loadIdea } from "@/features/board/idea-store";
import type { JobHandler } from "@/features/jobs/job-runner";
import { decisionsKeyOf, offerProposal } from "./proposal-store";

export const SELF_CONTAINED_RULES = `The text must stand alone:
- Describe the product, its behaviour and its edge cases. A stranger must be able to build it.
- Do not refer to a discussion, questions, decisions, "option A" or anything "above".
- Do not list questions, answers or decisions. Work them into the description.
- Do not add instructions for the implementer, coding rules or a glossary.
- Do not add a title. Start with the content and use level 2 headings.`;

const preciseSchema = z.object({
  description: z.string().describe("The full new description in Markdown"),
});

export const preparePreciseDescription: JobHandler = async ({ db, ideaId, ask }) => {
  const [idea, questions, glossary] = await Promise.all([
    loadIdea(db, ideaId),
    loadIdeaRows(db, "question", ideaId),
    loadIdeaRows(db, "glossaryTerm", ideaId),
  ]);
  if (!idea) return;
  const { description } = await ask({
    name: "precise_description",
    schema: preciseSchema,
    instructions: `Write one precise and complete product description from the current description and all decisions. A decision always wins over the description: drop every part of the description that contradicts it. Keep all facts that still hold. Do not invent features.\n\n${SELF_CONTAINED_RULES}`,
    context: buildIdeaContext({ idea, questions, glossary }),
  });
  await offerProposal(db, ideaId, {
    kind: "precise",
    bodyMarkdown: description.trim(),
    decisionsKey: decisionsKeyOf(questions),
  });
};
