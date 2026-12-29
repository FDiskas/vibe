import { useCallback } from "react";
import { useEvolu } from "@/db/evolu";
import type { Idea } from "@/db/rows";
import type { IdeaId } from "@/db/schema";
import { toastWithUndo } from "@/lib/undo";
import { IDEA_STATUS_LABELS } from "@/shared/statuses";
import { placeIdea, setIdeaDeleted, targetPosition, type BoardTarget } from "./idea-store";
import { startStatusWork } from "./status-flow";

export const useMoveIdea = (
  ideas: ReadonlyArray<Idea>,
): ((ideaId: IdeaId, target: BoardTarget) => void) => {
  const db = useEvolu();
  return useCallback(
    (ideaId, target) => {
      const idea = ideas.find(({ id }) => id === ideaId);
      if (!idea || target.beforeId === ideaId) return;
      placeIdea(db, ideaId, {
        status: target.status,
        position: targetPosition(ideas, ideaId, target),
      });
      if (idea.status === target.status) return;
      void startStatusWork(db, ideaId, target.status);
      toastWithUndo(`Perkelta į „${IDEA_STATUS_LABELS[target.status]}“`, () =>
        placeIdea(db, ideaId, idea),
      );
    },
    [db, ideas],
  );
};

export const useDeleteIdea = (): ((ideaId: IdeaId) => void) => {
  const db = useEvolu();
  return useCallback(
    (ideaId) => {
      setIdeaDeleted(db, ideaId, true);
      toastWithUndo("Idėja perkelta į šiukšlinę", () => setIdeaDeleted(db, ideaId, false));
    },
    [db],
  );
};
