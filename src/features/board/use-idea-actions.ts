import { useMemo } from "react";
import { useEvolu } from "@/db/evolu";
import type { Idea } from "@/db/rows";
import type { IdeaId } from "@/db/schema";
import { toFlag } from "@/db/values";
import { notifyWithUndo } from "@/lib/notify";
import { IDEA_STATUS_LABELS } from "@/shared/statuses";
import {
  archiveIdea,
  keepSettled,
  restoreIdea,
  saveIdeaState,
  setIdeaDeleted,
  setImplementationMark,
  targetPosition,
  type BoardTarget,
} from "./idea-store";
import { confirmReady } from "./status-flow";

export interface IdeaActions {
  move(ideaId: IdeaId, target: BoardTarget): Promise<void>;
  archive(idea: Idea): void;
  restore(idea: Idea): Promise<void>;
  markImplementing(idea: Idea, isImplementing: boolean): void;
  moveToTrash(ideaId: IdeaId): void;
}

/** Everything that a menu can do with an idea. Each action offers an undo. */
export const useIdeaActions = (ideas: ReadonlyArray<Idea>): IdeaActions => {
  const db = useEvolu();
  return useMemo(
    () => ({
      move: async (ideaId, target) => {
        const idea = ideas.find(({ id }) => id === ideaId);
        if (!idea || target.beforeId === ideaId) return;
        const isNewStatus = idea.status !== target.status;
        if (target.status === "ready" && isNewStatus && !(await confirmReady(db, ideaId))) return;
        saveIdeaState(db, ideaId, {
          ...idea,
          status: target.status,
          position: targetPosition(ideas, ideaId, target),
        });
        if (isNewStatus) await keepSettled(db, ideaId);
        if (isNewStatus)
          notifyWithUndo(`Perkelta į „${IDEA_STATUS_LABELS[target.status]}“`, () =>
            saveIdeaState(db, ideaId, idea),
          );
      },
      archive: (idea) => {
        archiveIdea(db, idea);
        notifyWithUndo("Idėja perkelta į archyvą", () => saveIdeaState(db, idea.id, idea));
      },
      restore: async (idea) => {
        const restored = await restoreIdea(db, idea);
        notifyWithUndo(`Idėja grąžinta į „${IDEA_STATUS_LABELS[restored.status]}“`, () =>
          saveIdeaState(db, idea.id, { ...restored, isArchived: toFlag(true) }),
        );
      },
      markImplementing: (idea, isImplementing) => {
        setImplementationMark(db, idea, isImplementing);
        notifyWithUndo(
          isImplementing ? "Pažymėta: „Įgyvendinama“" : "Žyma „Įgyvendinama“ nuimta",
          () => saveIdeaState(db, idea.id, idea),
        );
      },
      moveToTrash: (ideaId) => {
        setIdeaDeleted(db, ideaId, true);
        notifyWithUndo("Idėja perkelta į šiukšlinę", () => setIdeaDeleted(db, ideaId, false));
      },
    }),
    [db, ideas],
  );
};
