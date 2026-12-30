import { z } from "zod";
import { loadIdeaRows } from "@/db/queries";
import { loadIdea } from "@/features/board/idea-store";
import type { JobHandler } from "@/features/jobs/job-runner";
import { focusedContext } from "@/features/routing/context";
import { checkOptions, OPTION_RULES, optionFields, toStoredOptions } from "./options-answer";
import { updateQuestionSuggestion } from "./question-store";

/** Gives choices to a question that has none, for example one that the user wrote. */
export const suggest: JobHandler = async ({ db, ideaId, targetId, ask }) => {
  const idea = await loadIdea(db, ideaId);
  const questions = await loadIdeaRows(db, "question", ideaId);
  const question = questions.find((q) => q.id === targetId);
  if (!idea || !question || question.status !== "open") return;
  const focus = question.title + "\n" + question.bodyMarkdown;
  const context = await focusedContext(
    db,
    idea,
    questions,
    await loadIdeaRows(db, "glossaryTerm", ideaId),
    focus,
  );
  const answer = await ask({
    name: "suggestion",
    schema: z.object(optionFields),
    instructions: `Suggest options for the current question. ${OPTION_RULES}`,
    context: context + "\nCurrent question: " + focus,
    check: checkOptions,
  });
  updateQuestionSuggestion(db, question.id, {
    optionsJson: JSON.stringify(toStoredOptions(answer)),
  });
};
