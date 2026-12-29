import type { Comment, Question } from "@/db/rows";
import type { CommentId } from "@/db/schema";
import { comparePositions } from "@/db/values";
import type { IdeaStatus } from "@/shared/statuses";
import { normalizeText } from "@/lib/text";

/** Unanswered questions come first; the rest follow from the newest. */
export const sortQuestions = <Q extends Pick<Question, "status" | "position">>(
  questions: ReadonlyArray<Q>,
): Q[] => {
  const ordered = questions.toSorted(comparePositions);
  return [
    ...ordered.filter(({ status }) => status === "open"),
    ...ordered.filter(({ status }) => status !== "open").toReversed(),
  ];
};

/** What the user opened or closed by hand, and whether that question was still open then. */
export interface QuestionChoice {
  readonly id: Question["id"] | null;
  readonly wasOpen: boolean;
}

/** One question shows its content at a time. After an answer the next open question takes over. */
export const expandedQuestionId = (
  sorted: ReadonlyArray<Pick<Question, "id" | "status">>,
  choice: QuestionChoice | null,
): Question["id"] | null => {
  const firstOpen = sorted.find(({ status }) => status === "open")?.id ?? null;
  if (!choice) return firstOpen;
  if (choice.id === null) return null;
  const chosen = sorted.find(({ id }) => id === choice.id);
  const isAnswered = choice.wasOpen && chosen?.status !== "open";
  return chosen && !isAnswered ? chosen.id : firstOpen;
};

export type NextStep = "answer-open-question" | "generate-question" | "none";

/** One question at a time: a new one is prepared only when nothing is left to answer. */
export const nextQuestionStep = (
  ideaStatus: IdeaStatus,
  questions: ReadonlyArray<Pick<Question, "status">>,
): NextStep => {
  if (ideaStatus !== "questions") return "none";
  return questions.some(({ status }) => status === "open")
    ? "answer-open-question"
    : "generate-question";
};

export interface ReadyCheck {
  readonly ideaStatus: IdeaStatus;
  readonly openQuestions: number;
  readonly aiFoundNoQuestion: boolean;
}

export const shouldMoveToReady = ({
  ideaStatus,
  openQuestions,
  aiFoundNoQuestion,
}: ReadyCheck): boolean => ideaStatus === "questions" && openQuestions === 0 && aiFoundNoQuestion;

type MarkableComment = Pick<Comment, "id" | "bodyMarkdown" | "isAcceptedDecision">;

/** Only the last comment that equals the decision carries the "accepted" mark. */
export const findAcceptedComment = (
  comments: ReadonlyArray<MarkableComment>,
  decision: string | null,
): CommentId | null => {
  const wanted = normalizeText(decision ?? "");
  if (!wanted) return null;
  return (
    comments.findLast(({ bodyMarkdown }) => normalizeText(bodyMarkdown) === wanted)?.id ?? null
  );
};

export interface MarkChange {
  readonly id: CommentId;
  readonly isAccepted: boolean;
}

export const acceptedMarkChanges = (
  comments: ReadonlyArray<MarkableComment>,
  decision: string | null,
): MarkChange[] => {
  const acceptedId = findAcceptedComment(comments, decision);
  return comments
    .map(({ id, isAcceptedDecision }) => ({
      id,
      isAccepted: id === acceptedId,
      wasAccepted: Boolean(isAcceptedDecision),
    }))
    .filter(({ isAccepted, wasAccepted }) => isAccepted !== wasAccepted)
    .map(({ id, isAccepted }) => ({ id, isAccepted }));
};
