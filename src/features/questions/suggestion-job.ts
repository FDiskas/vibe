import { z } from "zod";
import { loadIdeaRows } from "@/db/queries";
import { loadIdea } from "@/features/board/idea-store";
import type { JobHandler } from "@/features/jobs/job-runner";
import { focusedContext } from "@/features/routing/context";
import { updateQuestionSuggestion } from "./question-store";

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
  const { decision } = await ask({
    name: "suggestion",
    schema: z.object({ decision: z.string() }),
    instructions:
      "Suggest one concrete self-contained decision for the current question, including edge cases.",
    context: context + "\nCurrent question: " + focus,
  });
  updateQuestionSuggestion(db, question.id, { suggestedDecisionMarkdown: decision });
};
