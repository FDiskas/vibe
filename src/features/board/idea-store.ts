import type { Db } from "@/db/evolu";
import { loadAllRows, loadIdeaRows } from "@/db/queries";
import type { Idea } from "@/db/rows";
import type { IdeaId } from "@/db/schema";
import { comparePositions, lastPosition, positionBetween, toFlag } from "@/db/values";
import { announce } from "@/features/automation/events";
import type { IdeaStatus } from "@/shared/statuses";

export interface NewIdea {
  readonly title: string;
  readonly descriptionMarkdown: string;
}

export const createIdea = (db: Db, input: NewIdea, ideas: ReadonlyArray<Idea>): IdeaId => {
  const position = lastPosition(ideas.filter((idea) => idea.status === "idea"));
  const { id } = db.insert("idea", { ...input, status: "idea", position });
  announce({ event: "idea-created", ideaId: id });
  return id;
};

export const loadIdea = async (db: Db, ideaId: IdeaId): Promise<Idea | null> =>
  (await loadAllRows(db, "idea")).find((idea) => idea.id === ideaId) ?? null;

export const updateIdea = (
  db: Db,
  id: IdeaId,
  changes: Partial<Pick<Idea, "title" | "implementationUrl" | "implementationNotes">>,
): void => {
  db.update("idea", { id, ...changes });
  if (changes.title !== undefined) announce({ event: "inputs-changed", ideaId: id });
};

/** The accepted export no longer matches the idea once a decision or the description changes. */
export const markPromptStale = (db: Db, idea: Idea): void => {
  if (idea.acceptedPromptMarkdown !== null && !idea.acceptedPromptStale) {
    db.update("idea", { id: idea.id, acceptedPromptStale: toFlag(true) });
  }
};

export const updateDescription = (db: Db, idea: Idea, descriptionMarkdown: string): void => {
  if (descriptionMarkdown === idea.descriptionMarkdown) return;
  db.update("idea", { id: idea.id, descriptionMarkdown });
  markPromptStale(db, idea);
  announce({ event: "inputs-changed", ideaId: idea.id });
};

export interface BoardTarget {
  readonly status: IdeaStatus;
  /** The card that the moved card goes before, or null for the end of the column. */
  readonly beforeId: IdeaId | null;
}

export const targetPosition = (
  ideas: ReadonlyArray<Pick<Idea, "id" | "status" | "position">>,
  movedId: IdeaId,
  { status, beforeId }: BoardTarget,
): string => {
  const column = ideas
    .filter((idea) => idea.status === status && idea.id !== movedId)
    .toSorted(comparePositions);
  const index = beforeId === null ? column.length : column.findIndex(({ id }) => id === beforeId);
  const insertAt = index === -1 ? column.length : index;
  return positionBetween(
    column[insertAt - 1]?.position ?? null,
    column[insertAt]?.position ?? null,
  );
};

export const placeIdea = (
  db: Db,
  id: IdeaId,
  // Named fields only: undo passes a whole row, and its system columns must not be written back.
  { status, position }: Pick<Idea, "status" | "position">,
): void => {
  db.update("idea", { id, status, position });
};

export const moveIdeaToStatus = async (db: Db, id: IdeaId, status: IdeaStatus): Promise<void> => {
  const ideas = await loadAllRows(db, "idea");
  placeIdea(db, id, {
    status,
    position: targetPosition(ideas, id, { status, beforeId: null }),
  });
};

export const setIdeaDeleted = (db: Db, id: IdeaId, isDeleted: boolean): void => {
  db.update("idea", { id, isDeleted: toFlag(isDeleted) });
};

export const loadOpenQuestionCount = async (db: Db, ideaId: IdeaId): Promise<number> =>
  (await loadIdeaRows(db, "question", ideaId)).filter(({ status }) => status === "open").length;
