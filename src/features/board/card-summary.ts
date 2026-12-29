import type { Attachment, Conflict, Question, VerificationItem } from "@/db/rows";

export interface CardSummary {
  readonly openQuestions: number;
  readonly openConflicts: number;
  readonly waitingItems: number;
  readonly thumbnail: Attachment | null;
}

export interface BoardRows {
  readonly questions: ReadonlyArray<Question>;
  readonly conflicts: ReadonlyArray<Conflict>;
  readonly items: ReadonlyArray<VerificationItem>;
  readonly attachments: ReadonlyArray<Attachment>;
}

const countByIdea = (rows: ReadonlyArray<{ readonly ideaId: string }>): Map<string, number> => {
  const counts = new Map<string, number>();
  for (const { ideaId } of rows) counts.set(ideaId, (counts.get(ideaId) ?? 0) + 1);
  return counts;
};

/** Returns a lookup of what each card shows besides its own text. */
export const summarizeCards = ({
  questions,
  conflicts,
  items,
  attachments,
}: BoardRows): ((ideaId: string) => CardSummary) => {
  const openQuestions = countByIdea(questions.filter(({ status }) => status === "open"));
  const openConflicts = countByIdea(conflicts.filter(({ status }) => status === "open"));
  const waitingItems = countByIdea(items.filter(({ status }) => status === "waiting"));
  return (ideaId) => {
    const image = attachments.find(
      (attachment) => attachment.ideaId === ideaId && attachment.ownerKind === "description",
    );
    return {
      openQuestions: openQuestions.get(ideaId) ?? 0,
      openConflicts: openConflicts.get(ideaId) ?? 0,
      waitingItems: waitingItems.get(ideaId) ?? 0,
      thumbnail: attachments.find(({ id }) => id === image?.thumbnailAttachmentId) ?? image ?? null,
    };
  };
};
