import type { Db } from "@/db/evolu";
import { loadIdeaRows, loadQuestionComments } from "@/db/queries";
import type { Idea, Question } from "@/db/rows";
import type { IdeaId, QuestionId } from "@/db/schema";
import { lastPosition, nowIso, toFlag } from "@/db/values";
import { loadIdea, markPromptStale } from "@/features/board/idea-store";
import { forgetDismissedConflicts } from "@/features/consistency/conflict-store";
import { enqueueJob } from "@/features/jobs/job-runner";
import type { DecisionSource, IdeaStatus } from "@/shared/statuses";
import { acceptedMarkChanges, findAcceptedComment, nextQuestionStep } from "./question-flow";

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

/** From these statuses on, a changed decision needs a new precise description. */
const HAS_PRECISE_DESCRIPTION = new Set<IdeaStatus>(["ready", "analyzing", "implementing", "done"]);

/** Prepares the next step after an answer: a new question, a check, or a new description. */
const continueAfterAnswer = async (db: Db, idea: Idea, questionId: QuestionId): Promise<void> => {
  const { id: ideaId, status } = idea;
  void enqueueJob(db, { kind: "consistency", ideaId, targetId: questionId });
  const questions = await loadIdeaRows(db, "question", ideaId);
  if (nextQuestionStep(status, questions) === "generate-question") {
    void enqueueJob(db, {
      kind: "question-generation",
      ideaId,
      targetId: null,
    });
  }
  if (HAS_PRECISE_DESCRIPTION.has(status)) {
    void enqueueJob(db, {
      kind: "precise-description",
      ideaId,
      targetId: null,
    });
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
  await forgetDismissedConflicts(db, question);
  const idea = await loadIdea(db, question.ideaId);
  if (!idea) return;
  markPromptStale(db, idea);
  await continueAfterAnswer(db, idea, question.id);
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
  const idea = await loadIdea(db, question.ideaId);
  if (!idea) return;
  if (question.status === "resolved") markPromptStale(db, idea);
  await continueAfterAnswer(db, idea, question.id);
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
  const idea = await loadIdea(db, question.ideaId);
  if (idea) markPromptStale(db, idea);
};

export const setNeedsReview = (db: Db, id: QuestionId, needsReview: boolean): void => {
  db.update("question", { id, needsReview: toFlag(needsReview) });
};
