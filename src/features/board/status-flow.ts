import type { Db } from "@/db/evolu";
import { loadIdeaRows } from "@/db/queries";
import type { IdeaId } from "@/db/schema";
import { enqueueJob } from "@/features/jobs/job-runner";
import { loadAiSetup } from "@/features/settings/setting-store";
import { decisionsKeyOf } from "@/features/proposals/proposal-store";
import type { IdeaStatus, JobKind } from "@/shared/statuses";
import { loadOpenQuestionCount, moveIdeaToStatus } from "./idea-store";

/** False when the user already answered a precise description for these decisions. */
const needsPreciseDescription = async (db: Db, ideaId: IdeaId): Promise<boolean> => {
  const [questions, proposals] = await Promise.all([
    loadIdeaRows(db, "question", ideaId),
    loadIdeaRows(db, "proposal", ideaId),
  ]);
  const key = decisionsKeyOf(questions);
  return !proposals.some(({ kind, decisionsKey }) => kind === "precise" && decisionsKey === key);
};

const statusWorkOf = async (
  db: Db,
  ideaId: IdeaId,
  status: IdeaStatus,
): Promise<JobKind | null> => {
  if (status === "questions" && (await loadOpenQuestionCount(db, ideaId)) === 0) {
    return "question-generation";
  }
  if (status === "ready" && (await needsPreciseDescription(db, ideaId))) {
    return "precise-description";
  }
  return null;
};

/** Starts the AI work that belongs to the status an idea has just entered, and tells which. */
export const startStatusWork = async (
  db: Db,
  ideaId: IdeaId,
  status: IdeaStatus,
): Promise<JobKind | null> => {
  const kind = await statusWorkOf(db, ideaId, status);
  if (kind === null || !(await loadAiSetup(db))) return null;
  void enqueueJob(db, { kind, ideaId, targetId: null });
  return kind;
};

export const changeIdeaStatus = async (
  db: Db,
  ideaId: IdeaId,
  status: IdeaStatus,
): Promise<void> => {
  await moveIdeaToStatus(db, ideaId, status);
  await startStatusWork(db, ideaId, status);
};
