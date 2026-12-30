import type { Db } from "@/db/evolu";
import type { Idea } from "@/db/rows";
import { keepSettled, moveIdeaToStatus, saveIdeaState } from "@/features/board/idea-store";
import { notifyWithUndo } from "@/lib/notify";
import { IDEA_STATUS_LABELS } from "@/shared/statuses";

/** Every question has its answer, so the idea goes on by itself and says so. */
export const moveToReady = async (db: Db, idea: Idea): Promise<void> => {
  await keepSettled(db, idea.id);
  await moveIdeaToStatus(db, idea.id, "ready");
  notifyWithUndo(`Visi klausimai atsakyti, idėja perkelta į „${IDEA_STATUS_LABELS.ready}“`, () =>
    saveIdeaState(db, idea.id, idea),
  );
};
