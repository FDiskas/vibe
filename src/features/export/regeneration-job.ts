import type { Db } from "@/db/evolu";
import { loadIdeaRows } from "@/db/queries";
import type { IdeaId } from "@/db/schema";
import { toFlag } from "@/db/values";
import { checkConsistency } from "@/features/consistency/consistency-job";
import type { JobHandler } from "@/features/jobs/job-runner";
import { setNeedsReview } from "@/features/questions/question-store";

/** The export is built from the description and glossary again once the corrected text is gone. */
export const discardAcceptedPrompt = (db: Db, ideaId: IdeaId): void => {
  db.update("idea", {
    id: ideaId,
    acceptedPromptMarkdown: null,
    acceptedPromptStale: toFlag(false),
  });
};

export const regenerateExport: JobHandler = async (context) => {
  const { db, ideaId } = context;
  discardAcceptedPrompt(db, ideaId);
  const result = await checkConsistency(context, []);
  if (result.found > 0) return result;
  for (const { id, needsReview } of await loadIdeaRows(db, "question", ideaId)) {
    if (needsReview) setNeedsReview(db, id, false);
  }
  return result;
};
