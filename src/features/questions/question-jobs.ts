import { z } from "zod";
import { loadIdeaRows, loadQuestionComments } from "@/db/queries";
import type { Question } from "@/db/rows";
import type { QuestionId } from "@/db/schema";
import { LENGTHS } from "@/features/ai/answer-lengths";
import { describeBlockers } from "@/features/analysis/analysis-context";
import { describeThread } from "@/features/ai/idea-context";
import { focusedContext } from "@/features/routing/context";
import { newTopics } from "./batch-job";
import { loadIdea } from "@/features/board/idea-store";
import { addNewTerms } from "@/features/glossary/glossary-store";
import type { JobHandler } from "@/features/jobs/job-runner";
import { isMetaQuestion, NO_META_QUESTIONS } from "./meta-question";
import { checkOptions, OPTION_RULES, optionFields, toStoredOptions } from "./options-answer";
import { choicesOf, recommendedOption } from "./question-options";
import { addQuestion, updateQuestionSuggestion } from "./question-store";

const DOMAIN_MODELING_RULES = `Rules for the product discussion:
- Sharpen a vague term to one canonical term. Name a conflict with an agreed term at once.
- Test decisions with concrete edge cases.
- Name a hard-to-reverse trade-off and its reason once, in a trade-off or the reply, not in the decision.
- A decision is a plain, self-contained product statement. It never says "option A" or "as discussed".
- Never discuss the final prompt, an export, or wording for an implementing agent.
- Do not ask about an MVP or about prompt engineering.
- ${NO_META_QUESTIONS}`;

const glossaryField = z
  .array(z.object({ term: z.string(), definition: z.string().describe(LENGTHS.definition) }))
  .describe(
    "Only new domain terms that the decisions use and that are not in the listed glossary terms. Usually empty.",
  );

const nextQuestionSchema = z.object({
  question: z
    .object({
      title: z.string().describe(LENGTHS.questionTitle),
      body: z.string().describe(LENGTHS.questionBody),
      ...optionFields,
    })
    .nullable()
    .describe("Null when no serious question remains"),
  glossary: glossaryField,
});
type NextQuestion = NonNullable<z.infer<typeof nextQuestionSchema>["question"]>;

const checkNextQuestion = (
  existing: ReadonlyArray<Pick<Question, "title">>,
  question: NextQuestion,
): string | null =>
  isMetaQuestion({ title: question.title })
    ? `Ask about the product, not about the state of the decisions: ${question.title}`
    : (newTopics(existing, [question]) ?? checkOptions(question));

export const generateQuestion: JobHandler = async ({ db, ideaId, ask }) => {
  const [idea, questions, glossary, reports] = await Promise.all([
    loadIdea(db, ideaId),
    loadIdeaRows(db, "question", ideaId),
    loadIdeaRows(db, "glossaryTerm", ideaId),
    loadIdeaRows(db, "analysisReport", ideaId),
  ]);
  if (!idea) return;
  const blockers = describeBlockers(reports.at(-1));

  const answer = await ask({
    name: "next_question",
    check: ({ question }) => (question ? checkNextQuestion(questions, question) : null),
    schema: nextQuestionSchema,
    instructions: `Find the ONE most important open question about this product. Do not repeat or reopen a topic that a decision already closes, also when it closes the topic indirectly. Do not repeat the other covered topics. Return null when the remaining details do not change the product in a serious way. ${OPTION_RULES}\n\n${DOMAIN_MODELING_RULES}`,
    context: [
      await focusedContext(db, idea, questions, glossary),
      ...(blockers ? [`## Blockers from the feasibility analysis\n\n${blockers}`] : []),
    ].join("\n\n"),
  });

  await addNewTerms(db, ideaId, answer.glossary);
  if (!answer.question) return { found: 0 };
  await addQuestion(db, ideaId, {
    title: answer.question.title,
    bodyMarkdown: answer.question.body,
    options: toStoredOptions(answer.question),
  });
  return { found: 1 };
};

const questionReplySchema = z.object({
  reply: z.string().describe(`The answer to the last user comment. ${LENGTHS.reply}`),
  suggestedDecision: z
    .string()
    .nullable()
    .describe(
      `The updated decision, or null when the current suggestion still fits. ${LENGTHS.decision}`,
    ),
  cancelReason: z
    .string()
    .nullable()
    .describe(
      `Set only when the question no longer matters because the feature will not exist. ${LENGTHS.listItem}`,
    ),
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
      await focusedContext(
        db,
        idea,
        questions,
        glossary,
        question.title + " " + comments.at(-1)?.bodyMarkdown,
      ),
      `## Current question\n\n### ${question.title}\n\n${question.bodyMarkdown}`,
      `## Current suggested decision\n\n${question.decisionMarkdown ?? recommendedOption(choicesOf(question))?.decision ?? "(none)"}`,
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
