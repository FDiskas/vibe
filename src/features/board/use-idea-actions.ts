import { useCallback } from "react";
import { useEvolu } from "@/db/evolu";
import type { Idea } from "@/db/rows";
import type { IdeaId } from "@/db/schema";
import { JOB_KIND_LABELS } from "@/features/jobs/job-view";
import { notifyWithUndo } from "@/lib/notify";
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
      const announce = async (): Promise<void> => {
        const kind = await startStatusWork(db, ideaId, target.status);
        notifyWithUndo(
          `Perkelta į „${IDEA_STATUS_LABELS[target.status]}“`,
          () => placeIdea(db, ideaId, idea),
          kind ? { description: `Prasidėjo DI darbas: ${JOB_KIND_LABELS[kind].name}` } : {},
        );
      };
      void announce();
    },
    [db, ideas],
  );
};

export const useDeleteIdea = (): ((ideaId: IdeaId) => void) => {
  const db = useEvolu();
  return useCallback(
    (ideaId) => {
      setIdeaDeleted(db, ideaId, true);
      notifyWithUndo("Idėja perkelta į šiukšlinę", () => setIdeaDeleted(db, ideaId, false));
    },
    [db],
  );
};
