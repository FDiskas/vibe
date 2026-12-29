import { z } from "zod";
import { loadIdeaRows } from "@/db/queries";
import { LENGTHS } from "@/features/ai/answer-lengths";
import { describeThread } from "@/features/ai/idea-context";
import { focusedContext } from "@/features/routing/context";
import { loadIdea } from "@/features/board/idea-store";
import type { JobContext, JobHandler } from "@/features/jobs/job-runner";
import { offerProposal } from "@/features/proposals/proposal-store";
import { normalizeText } from "@/lib/text";

const discussionSchema = z.object({
  reply: z.string().describe(`The message for the discussion. ${LENGTHS.discussionReply}`),
  proposedDescription: z
    .string()
    .nullable()
    .describe("The full corrected description, or null when no correction is needed"),
});

const PROPOSAL_RULE =
  "Propose a corrected description only when the discussion gives a clear reason. Keep the user's meaning. Never repeat a rejected proposal.";

const discuss = async (
  { db, ideaId, ask }: JobContext,
  { instructions, webSearch }: { readonly instructions: string; readonly webSearch: boolean },
): Promise<void> => {
  const [idea, questions, glossary, comments, proposals] = await Promise.all([
    loadIdea(db, ideaId),
    loadIdeaRows(db, "question", ideaId),
    loadIdeaRows(db, "glossaryTerm", ideaId),
    loadIdeaRows(db, "ideaComment", ideaId),
    loadIdeaRows(db, "proposal", ideaId),
  ]);
  if (!idea) return;
  const rejected = proposals
    .filter(({ kind, status }) => kind === "description" && status === "rejected")
    .map(({ bodyMarkdown }) => `---\n${bodyMarkdown}`)
    .join("\n");

  const { reply, proposedDescription } = await ask({
    name: "idea_discussion",
    schema: discussionSchema,

    webSearch,
    instructions: `${instructions}\n${PROPOSAL_RULE}`,
    context: [
      await focusedContext(db, idea, questions, glossary, comments.at(-1)?.bodyMarkdown),
      describeThread(comments),
      ...(rejected ? [`## Rejected description proposals\n\n${rejected}`] : []),
    ].join("\n\n"),
  });

  db.insert("ideaComment", { ideaId, author: "ai", bodyMarkdown: reply });
  const proposal = proposedDescription?.trim();
  if (proposal && normalizeText(proposal) !== normalizeText(idea.descriptionMarkdown)) {
    await offerProposal(db, ideaId, {
      kind: "description",
      bodyMarkdown: proposal,
    });
  }
};

export const discussIdea: JobHandler = (context) =>
  discuss(context, {
    webSearch: true,
    instructions: context.setup.capabilities.webSearch
      ? "Judge the idea honestly: should it grow or shrink, does something better already exist online, and what is missing. Search the web and give links to the products that you found. Never invent a product, a price or a limit."
      : "Judge the idea honestly: should it grow or shrink, and what is missing. You cannot search the web. Say plainly that you did not check whether a similar product exists.",
  });

export const replyToIdea: JobHandler = (context) =>
  discuss(context, {
    webSearch: false,
    instructions: "Answer the user's last comment in the discussion of the idea.",
  });
