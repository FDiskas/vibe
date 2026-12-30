import type { Db } from "@/db/evolu";
import { loadIdeaRows, loadQuestionComments } from "@/db/queries";
import type { Question } from "@/db/rows";
import type { IdeaId, QuestionId } from "@/db/schema";
import { lastPosition, nowIso, toFlag } from "@/db/values";
import { announce } from "@/features/automation/events";
import { loadIdea, markPromptStale, moveIdeaToStatus } from "@/features/board/idea-store";
import { normalizeText } from "@/lib/text";
import type { DecisionSource } from "@/shared/statuses";
import { isMetaQuestion } from "./meta-question";
import { acceptedMarkChanges } from "./question-flow";
import type { StoredOptions } from "./question-options";

export interface NewQuestion {
  readonly title: string;
  readonly bodyMarkdown: string;
  readonly suggestedDecisionMarkdown?: string | null;
  readonly options?: StoredOptions | null;
  readonly technologyArea?: Question["technologyArea"];
  readonly adrReason?: string | null;
  /** "suggested" when the user did not ask for the question. */
  readonly status?: "open" | "suggested";
}

export const addQuestion = async (
  db: Db,
  ideaId: IdeaId,
  {
    title,
    bodyMarkdown,
    suggestedDecisionMarkdown = null,
    options = null,
    technologyArea = null,
    adrReason = null,
    status = "open",
  }: NewQuestion,
): Promise<QuestionId> => {
  const questions = await loadIdeaRows(db, "question", ideaId);
  const { id } = db.insert("question", {
    ideaId,
    title,
    bodyMarkdown,
    suggestedDecisionMarkdown,
    optionsJson: options && JSON.stringify(options),
    technologyArea,
    adrReason,
    status,
    position: lastPosition(questions),
  });
  // A question about the work itself is no step of the path, so it does not move the idea back.
  if (status === "open" && !isMetaQuestion({ title })) await returnToQuestions(db, ideaId);
  return id;
};

/** Adds questions that change nothing until the user accepts them. A known title is not repeated. */
export const suggestQuestions = async (
  db: Db,
  ideaId: IdeaId,
  suggestions: ReadonlyArray<NewQuestion>,
): Promise<void> => {
  const questions = await loadIdeaRows(db, "question", ideaId);
  const known = new Set(questions.map(({ title }) => normalizeText(title)));
  for (const suggestion of suggestions) {
    const title = normalizeText(suggestion.title);
    if (known.has(title) || isMetaQuestion(suggestion)) continue;
    known.add(title);
    await addQuestion(db, ideaId, { ...suggestion, status: "suggested" });
  }
};

const returnToQuestions = async (db: Db, ideaId: IdeaId): Promise<void> => {
  const idea = await loadIdea(db, ideaId);
  if (!idea || idea.status === "questions") return;
  await moveIdeaToStatus(db, ideaId, "questions");
  // The question may be cancelled without a new decision, and then the idea has to go on again.
  db.update("idea", { id: ideaId, settledKey: null });
};

type SuggestedQuestion = Pick<Question, "id" | "ideaId">;

export const acceptSuggestedQuestion = async (
  db: Db,
  { id, ideaId }: SuggestedQuestion,
): Promise<void> => {
  db.update("question", { id, status: "open" });
  await returnToQuestions(db, ideaId);
};

/** The question stays cancelled, so the next analysis does not suggest it again. */
export const rejectSuggestedQuestion = (db: Db, { id }: SuggestedQuestion): void => {
  db.update("question", { id, status: "cancelled" });
};

export const restoreSuggestedQuestion = (db: Db, { id }: SuggestedQuestion): void => {
  db.update("question", { id, status: "suggested" });
};

export const updateQuestionSuggestion = (
  db: Db,
  id: QuestionId,
  suggestion: Partial<
    Pick<Question, "suggestedDecisionMarkdown" | "suggestedCancelReason" | "optionsJson">
  >,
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
  /** The reason of a hard-to-reverse decision. Left out, the stored reason stays. */
  readonly adrReason?: string | null;
  /** True when the user took the recommended option as it was. */
  readonly isRecommended?: boolean;
}

/** The app itself keeps the technologies in the export up to date, so the corrected text holds. */
const markDecisionChanged = async (
  db: Db,
  { ideaId, technologyArea }: Pick<Question, "ideaId" | "technologyArea">,
): Promise<void> => {
  if (technologyArea) return;
  const idea = await loadIdea(db, ideaId);
  if (idea) markPromptStale(db, idea);
};

export const decideQuestion = async (
  db: Db,
  question: Question,
  { markdown, source, adrReason, isRecommended = false }: Decision,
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
    postponedAt: null,
    resolvedAt: nowIso(),
    isRecommendationAccepted: toFlag(isRecommended),
    ...(adrReason !== undefined && { adrReason }),
  });
  await markAcceptedComment(db, question.id, decision);
  announce({ event: "decision-saved", ideaId: question.ideaId });
  await markDecisionChanged(db, question);
};

/** The question waits, and comes back before the idea counts as ready. */
export const postponeQuestion = (db: Db, { id, ideaId }: Pick<Question, "id" | "ideaId">): void => {
  db.update("question", { id, postponedAt: nowIso() });
  announce({ event: "question-postponed", ideaId });
};

/** Puts an answer back as it was. The caller restores what else the answer changed. */
export const restoreAnswer = async (db: Db, question: Question): Promise<void> => {
  const { id, status, decisionMarkdown, decisionSource, resolvedAt, adrReason } = question;
  const { decisionRole, postponedAt, isRecommendationAccepted, suggestedCancelReason } = question;
  db.update("question", {
    id,
    status,
    decisionMarkdown,
    decisionSource,
    resolvedAt,
    adrReason,
    decisionRole,
    postponedAt,
    isRecommendationAccepted,
    suggestedCancelReason,
  });
  await markAcceptedComment(db, id, decisionMarkdown);
  announce({ event: "inputs-changed", ideaId: question.ideaId });
};

export const cancelQuestion = async (db: Db, question: Question): Promise<void> => {
  db.update("question", {
    id: question.id,
    status: "cancelled",
    decisionMarkdown: null,
    needsReview: toFlag(false),
    postponedAt: null,
    resolvedAt: nowIso(),
  });
  await markAcceptedComment(db, question.id, null);
  announce({ event: "question-closed", ideaId: question.ideaId });
  if (question.status === "resolved") await markDecisionChanged(db, question);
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
    postponedAt: null,
    isRecommendationAccepted: null,
    suggestedDecisionMarkdown: question.decisionMarkdown ?? question.suggestedDecisionMarkdown,
    ...(question.decisionRole === "resolution" && { decisionRole: null }),
  });
  await markAcceptedComment(db, question.id, null);
  announce({ event: "inputs-changed", ideaId: question.ideaId });
  await markDecisionChanged(db, question);
};

export const setDecisionRole = (
  db: Db,
  id: QuestionId,
  decisionRole: Question["decisionRole"],
): void => {
  db.update("question", { id, decisionRole });
};

export const setNeedsReview = (db: Db, id: QuestionId, needsReview: boolean): void => {
  db.update("question", { id, needsReview: toFlag(needsReview) });
};
