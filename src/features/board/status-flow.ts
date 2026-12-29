import type { Db } from "@/db/evolu";
import { loadIdeaRows } from "@/db/queries";
import type { IdeaId } from "@/db/schema";
import { enqueueJob } from "@/features/jobs/job-runner";
import { decisionsKeyOf } from "@/features/proposals/proposal-store";
import type { IdeaStatus } from "@/shared/statuses";
import { loadOpenQuestionCount, moveIdeaToStatus } from "./idea-store";

/** Prepares a precise description unless the user already answered one for these decisions. */
const preparePreciseDescription = async (db: Db, ideaId: IdeaId): Promise<void> => {
  const [questions, proposals] = await Promise.all([
    loadIdeaRows(db, "question", ideaId),
    loadIdeaRows(db, "proposal", ideaId),
  ]);
  const key = decisionsKeyOf(questions);
  const isPrepared = proposals.some(
    ({ kind, decisionsKey }) => kind === "precise" && decisionsKey === key,
  );
  if (!isPrepared)
    void enqueueJob(db, {
      kind: "precise-description",
      ideaId,
      targetId: null,
    });
};

/** Starts the AI work that belongs to the status an idea has just entered. */
export const startStatusWork = async (
  db: Db,
  ideaId: IdeaId,
  status: IdeaStatus,
): Promise<void> => {
  if (status === "questions" && (await loadOpenQuestionCount(db, ideaId)) === 0) {
    void enqueueJob(db, {
      kind: "question-generation",
      ideaId,
      targetId: null,
    });
  }
  if (status === "ready") await preparePreciseDescription(db, ideaId);
};

export const changeIdeaStatus = async (
  db: Db,
  ideaId: IdeaId,
  status: IdeaStatus,
): Promise<void> => {
  await moveIdeaToStatus(db, ideaId, status);
  await startStatusWork(db, ideaId, status);
};
