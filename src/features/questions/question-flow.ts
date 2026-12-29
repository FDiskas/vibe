import type { Comment, Question } from "@/db/rows";
import type { CommentId } from "@/db/schema";
import { comparePositions } from "@/db/values";
import { normalizeText } from "@/lib/text";

/** One question at a time: the oldest open one. */
export const currentQuestion = <Q extends Pick<Question, "status" | "position">>(
  questions: ReadonlyArray<Q>,
): Q | null => questions.toSorted(comparePositions).find(({ status }) => status === "open") ?? null;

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
