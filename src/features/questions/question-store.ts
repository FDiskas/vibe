import type { Db } from "@/db/evolu";
import { loadIdeaRows, loadQuestionComments } from "@/db/queries";
import type { Question } from "@/db/rows";
import type { IdeaId, QuestionId } from "@/db/schema";
import { lastPosition, nowIso, toFlag } from "@/db/values";
import { announce } from "@/features/automation/events";
import { loadIdea, markPromptStale } from "@/features/board/idea-store";
import type { DecisionSource } from "@/shared/statuses";
import { acceptedMarkChanges, findAcceptedComment } from "./question-flow";

export interface NewQuestion {
  readonly title: string;
  readonly bodyMarkdown: string;
  readonly suggestedDecisionMarkdown?: string | null;
}

export const addQuestion = async (
  db: Db,
  ideaId: IdeaId,
  { title, bodyMarkdown, suggestedDecisionMarkdown = null }: NewQuestion,
): Promise<QuestionId> => {
  const questions = await loadIdeaRows(db, "question", ideaId);
  return db.insert("question", {
    ideaId,
    title,
    bodyMarkdown,
    suggestedDecisionMarkdown,
    status: "open",
    position: lastPosition(questions),
  }).id;
};

export const updateQuestionSuggestion = (
  db: Db,
  id: QuestionId,
  suggestion: Partial<Pick<Question, "suggestedDecisionMarkdown" | "suggestedCancelReason">>,
): void => {
  db.update("question", { id, ...suggestion });
};

const markAcceptedComment = async (
  db: Db,
  questionId: QuestionId,
  decision: string | null,
): Promise<void> => {
  const comments = await loadQuestionComments(db, questionId);
  for (const { id, isAccepted } of acceptedMarkChanges(comments, decision)) {
    db.update("comment", { id, isAcceptedDecision: toFlag(isAccepted) });
  }
};

export interface Decision {
  readonly markdown: string;
  readonly source: DecisionSource;
}

export const decideQuestion = async (
  db: Db,
  question: Question,
  { markdown, source }: Decision,
): Promise<void> => {
  const decision = markdown.trim();
  if (!decision) return;
  db.update("question", {
    id: question.id,
    status: "resolved",
    decisionMarkdown: decision,
    decisionSource: source,
    suggestedCancelReason: null,
    needsReview: toFlag(false),
    resolvedAt: nowIso(),
  });
  if (source === "ai-suggested") {
    const comments = await loadQuestionComments(db, question.id);
    if (findAcceptedComment(comments, decision) === null) {
      db.insert("comment", {
        questionId: question.id,
        author: "ai",
        bodyMarkdown: decision,
      });
    }
  }
  await markAcceptedComment(db, question.id, decision);
  announce({ event: "decision-saved", ideaId: question.ideaId });
  const idea = await loadIdea(db, question.ideaId);
  if (!idea) return;
  markPromptStale(db, idea);
};

export const cancelQuestion = async (db: Db, question: Question): Promise<void> => {
  db.update("question", {
    id: question.id,
    status: "cancelled",
    decisionMarkdown: null,
    needsReview: toFlag(false),
    resolvedAt: nowIso(),
  });
  await markAcceptedComment(db, question.id, null);
  announce({ event: "inputs-changed", ideaId: question.ideaId });
  const idea = await loadIdea(db, question.ideaId);
  if (!idea) return;
  if (question.status === "resolved") markPromptStale(db, idea);
};

/** Its answer never reached a product text, so nothing else changes and the answer stays readable. */
export const cancelMetaQuestion = (db: Db, id: QuestionId): void => {
  db.update("question", { id, status: "cancelled" });
};

export const restoreMetaQuestion = (
  db: Db,
  { id, status }: Pick<Question, "id" | "status">,
): void => {
  db.update("question", { id, status });
};

export const reopenQuestion = async (db: Db, question: Question): Promise<void> => {
  db.update("question", {
    id: question.id,
    status: "open",
    decisionMarkdown: null,
    decisionSource: null,
    resolvedAt: null,
    suggestedDecisionMarkdown: question.decisionMarkdown ?? question.suggestedDecisionMarkdown,
  });
  await markAcceptedComment(db, question.id, null);
  announce({ event: "inputs-changed", ideaId: question.ideaId });
  const idea = await loadIdea(db, question.ideaId);
  if (idea) markPromptStale(db, idea);
};

export const setNeedsReview = (db: Db, id: QuestionId, needsReview: boolean): void => {
  db.update("question", { id, needsReview: toFlag(needsReview) });
};
