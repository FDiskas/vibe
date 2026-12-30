import type { Db } from "@/db/evolu";
import { fromStoredIdea, type IdeaState } from "@/db/idea-status";
import { loadStatusHistory } from "@/db/legacy-ideas";
import { loadAllRows, loadIdeaRows } from "@/db/queries";
import type { Idea } from "@/db/rows";
import type { IdeaId } from "@/db/schema";
import { comparePositions, lastPosition, positionBetween, toFlag } from "@/db/values";
import { announce } from "@/features/automation/events";
import { productSetVersion } from "@/features/consistency/decision-set";
import type { IdeaStatus } from "@/shared/statuses";

export interface NewIdea {
  readonly title: string;
  readonly descriptionMarkdown: string;
  /** True when the app made the title, so that it may find a better one. */
  readonly isTitleGenerated?: boolean;
}

export const createIdea = (
  db: Db,
  { isTitleGenerated = false, ...input }: NewIdea,
  ideas: ReadonlyArray<Idea>,
): IdeaId => {
  const position = lastPosition(ideas.filter((idea) => idea.status === "idea"));
  const { id } = db.insert("idea", {
    ...input,
    isTitleGenerated: toFlag(isTitleGenerated),
    status: "idea",
    position,
  });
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
  if (changes.title === undefined) return;
  // The user named the idea, so no job may rename it.
  db.update("idea", { id, isTitleGenerated: toFlag(false) });
  announce({ event: "inputs-changed", ideaId: id });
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

/** Writes the whole state at once, so no status of an earlier version stays behind. */
export const saveIdeaState = (
  db: Db,
  id: IdeaId,
  // Named fields only: undo passes a whole row, and its system columns must not be written back.
  { status, position, isArchived, isImplementing }: IdeaState,
): void => {
  db.update("idea", { id, status, position, isArchived, isImplementing });
};

/** The user chose the status for these decisions, so the app does not move the idea again. */
export const keepSettled = async (db: Db, id: IdeaId): Promise<void> => {
  const questions = await loadIdeaRows(db, "question", id);
  db.update("idea", { id, settledKey: productSetVersion(questions) });
};

export const moveIdeaToStatus = async (db: Db, id: IdeaId, status: IdeaStatus): Promise<void> => {
  const ideas = await loadAllRows(db, "idea");
  const idea = ideas.find((candidate) => candidate.id === id);
  if (!idea) return;
  const position = targetPosition(ideas, id, { status, beforeId: null });
  saveIdeaState(db, id, { ...idea, status, position });
};

export const archiveIdea = (db: Db, idea: Idea): void =>
  saveIdeaState(db, idea.id, { ...idea, isArchived: toFlag(true) });

/** An idea that an earlier version cancelled has its last status only in the change history. */
export const restoreIdea = async (db: Db, idea: Idea): Promise<IdeaState> => {
  const [latest, ...earlier] = await loadStatusHistory(db, idea.id);
  const last =
    latest === "cancelled" ? earlier.find((status) => status !== "cancelled") : undefined;
  const state: IdeaState = {
    ...(last ? fromStoredIdea({ ...idea, status: last, isImplementing: null }) : idea),
    isArchived: toFlag(false),
  };
  saveIdeaState(db, idea.id, state);
  return state;
};

export const setImplementationMark = (db: Db, idea: Idea, isImplementing: boolean): void =>
  saveIdeaState(db, idea.id, { ...idea, isImplementing: toFlag(isImplementing) });

export const setIdeaDeleted = (db: Db, id: IdeaId, isDeleted: boolean): void => {
  db.update("idea", { id, isDeleted: toFlag(isDeleted) });
};
