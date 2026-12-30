import { z } from "zod";
import { loadIdeaRows } from "@/db/queries";
import { LENGTHS } from "@/features/ai/answer-lengths";
import { describeBlockers } from "@/features/analysis/analysis-context";
import { loadIdea } from "@/features/board/idea-store";
import type { JobHandler } from "@/features/jobs/job-runner";
import { focusedContext } from "@/features/routing/context";
import { normalizeText } from "@/lib/text";
import { isMetaQuestion, NO_META_QUESTIONS, productQuestions } from "./meta-question";
import { checkOptions, OPTION_RULES, optionFields, toStoredOptions } from "./options-answer";
import { addQuestion } from "./question-store";

const batch = z.object({
  questions: z.array(
    z.object({
      title: z.string().describe(LENGTHS.questionTitle),
      body: z.string().describe(LENGTHS.questionBody),
      ...optionFields,
    }),
  ),
});
/** More questions with their options would not fit into one answer. */
const MAX_QUESTIONS = 6;

export function newTopics(
  existing: readonly { title: string }[],
  proposed: readonly { title: string }[],
) {
  if (proposed.length > MAX_QUESTIONS) return `Return at most ${MAX_QUESTIONS} questions.`;
  const seen = new Set(existing.map((q) => normalizeText(q.title)));
  for (const { title } of proposed) {
    const key = normalizeText(title);
    if (!key || seen.has(key)) return "Omit empty or repeated topics: " + title;
    seen.add(key);
  }
  return null;
}
export const generateBatch: JobHandler = async ({ db, ideaId, ask }) => {
  const idea = await loadIdea(db, ideaId);
  if (!idea) return;
  const [questions, terms, reports] = await Promise.all([
    loadIdeaRows(db, "question", ideaId),
    loadIdeaRows(db, "glossaryTerm", ideaId),
    loadIdeaRows(db, "analysisReport", ideaId),
  ]);
  const answer = await ask({
    name: "question_batch",
    schema: batch,
    instructions:
      "Ask up to six distinct high-impact product questions in priority order. Never reopen covered topics or invent filler. No implementation or prompt-engineering questions. " +
      `${OPTION_RULES} ${NO_META_QUESTIONS}`,
    context:
      (await focusedContext(db, idea, questions, terms)) + "\n" + describeBlockers(reports.at(-1)),
    check: ({ questions: asked }) =>
      newTopics(questions, asked) ??
      asked.map(checkOptions).find((problem) => problem !== null) ??
      null,
    clean: (result) => ({
      value: { ...result, questions: productQuestions(result.questions) },
      dropped: result.questions
        .filter(isMetaQuestion)
        .map(({ title }) => `meta question: ${title}`),
    }),
  });
  const current = await loadIdeaRows(db, "question", ideaId);
  const added = answer.questions.filter(({ title }) => !newTopics(current, [{ title }]));
  for (const question of added)
    await addQuestion(db, ideaId, {
      title: question.title,
      bodyMarkdown: question.body,
      options: toStoredOptions(question),
    });
  return { found: added.length };
};
