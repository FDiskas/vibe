import { z } from "zod";
import { loadIdeaRows, loadQuestionComments } from "@/db/queries";
import type { QuestionId } from "@/db/schema";
import { buildIdeaContext, describeThread } from "@/features/ai/idea-context";
import { loadIdeaImages } from "@/features/attachments/ai-images";
import { loadIdea } from "@/features/board/idea-store";
import { changeIdeaStatus } from "@/features/board/status-flow";
import { mergeGlossary } from "@/features/glossary/glossary-store";
import type { JobHandler } from "@/features/jobs/job-runner";
import { shouldMoveToReady } from "./question-flow";
import { addQuestion, updateQuestionSuggestion } from "./question-store";

const DOMAIN_MODELING_RULES = `Rules for the product discussion:
- Sharpen a vague term to one canonical term. Name a conflict with an agreed term at once.
- Test decisions with concrete edge cases.
- When a decision is a hard-to-reverse trade-off, state that and its reason inside the decision.
- A decision is a plain, self-contained product statement. It never says "option A" or "as discussed".
- Never discuss the final prompt, an export, or wording for an implementing agent.
- Do not ask about an MVP or about prompt engineering.`;

const glossaryField = z
  .array(z.object({ term: z.string(), definition: z.string() }))
  .describe("New canonical terms from the decisions. Empty when there are none.");

const nextQuestionSchema = z.object({
  question: z
    .object({
      title: z.string().describe("A short question, at most 12 words"),
      body: z.string().describe("Why it matters, concrete options, and a recommendation"),
      suggestedDecision: z.string().describe("The recommended answer as a self-contained decision"),
    })
    .nullable()
    .describe("Null when no serious question remains"),
  glossary: glossaryField,
});

export const generateQuestion: JobHandler = async ({ db, ideaId, ask }) => {
  const [idea, questions, glossary, reports, images] = await Promise.all([
    loadIdea(db, ideaId),
    loadIdeaRows(db, "question", ideaId),
    loadIdeaRows(db, "glossaryTerm", ideaId),
    loadIdeaRows(db, "analysisReport", ideaId),
    loadIdeaImages(db, ideaId),
  ]);
  if (!idea) return;
  const otherTopics = questions
    .filter(({ status }) => status !== "resolved")
    .map(({ status, title }) => `- ${title} (${status})`)
    .join("\n");
  const blockers = reports.at(-1)?.blockersMarkdown;

  const answer = await ask({
    name: "next_question",
    images,
    schema: nextQuestionSchema,
    instructions: `Find the ONE most important open question about this product. Do not repeat or reopen a topic that a decision already closes, also when it closes the topic indirectly. Do not repeat the questions listed as open or cancelled. Return null when the remaining details do not change the product in a serious way.\n\n${DOMAIN_MODELING_RULES}`,
    context: [
      buildIdeaContext({ idea, questions, glossary }),
      ...(otherTopics ? [`## Open and cancelled questions\n\n${otherTopics}`] : []),
      ...(blockers ? [`## Blockers from the feasibility analysis\n\n${blockers}`] : []),
    ].join("\n\n"),
  });

  await mergeGlossary(db, ideaId, answer.glossary);
  if (answer.question) {
    await addQuestion(db, ideaId, {
      title: answer.question.title,
      bodyMarkdown: answer.question.body,
      suggestedDecisionMarkdown: answer.question.suggestedDecision,
    });
    return;
  }
  // The user may have moved the card or added a question while the AI was working.
  const [currentIdea, currentQuestions] = await Promise.all([
    loadIdea(db, ideaId),
    loadIdeaRows(db, "question", ideaId),
  ]);
  const isReady =
    currentIdea !== null &&
    shouldMoveToReady({
      ideaStatus: currentIdea.status,
      openQuestions: currentQuestions.filter(({ status }) => status === "open").length,
      aiFoundNoQuestion: true,
    });
  if (isReady) await changeIdeaStatus(db, ideaId, "ready");
};

const questionReplySchema = z.object({
  reply: z.string().describe("A concise answer to the last user comment"),
  suggestedDecision: z
    .string()
    .nullable()
    .describe("The updated decision, or null when the current suggestion still fits"),
  cancelReason: z
    .string()
    .nullable()
    .describe("Set only when the question no longer matters because the feature will not exist"),
});

export const replyToQuestion: JobHandler = async ({ db, ideaId, targetId, ask }) => {
  const questionId = targetId as QuestionId;
  const [idea, questions, glossary, comments] = await Promise.all([
    loadIdea(db, ideaId),
    loadIdeaRows(db, "question", ideaId),
    loadIdeaRows(db, "glossaryTerm", ideaId),
    loadQuestionComments(db, questionId),
  ]);
  const question = questions.find(({ id }) => id === questionId);
  if (!idea || !question) return;

  const answer = await ask({
    name: "question_reply",
    schema: questionReplySchema,
    instructions: `Answer the user's last comment about the current question. Update the suggested decision when the discussion changes it. Judge the meaning of the comment in context, not its wording: when it makes the question worthless because the feature will not exist, give a cancelReason and no decision. A meaningful restriction is still a decision.\n\n${DOMAIN_MODELING_RULES}`,
    context: [
      buildIdeaContext({
        idea,
        questions: questions.filter(({ id }) => id !== questionId),
        glossary,
      }),
      `## Current question\n\n### ${question.title}\n\n${question.bodyMarkdown}`,
      `## Current suggested decision\n\n${question.suggestedDecisionMarkdown ?? "(none)"}`,
      describeThread(comments),
    ].join("\n\n"),
  });

  db.insert("comment", {
    questionId,
    author: "ai",
    bodyMarkdown: answer.reply,
  });
  updateQuestionSuggestion(db, questionId, {
    suggestedCancelReason: answer.cancelReason,
    ...(answer.suggestedDecision && {
      suggestedDecisionMarkdown: answer.suggestedDecision,
    }),
  });
};
