import { z } from "zod";
import type { Db } from "@/db/evolu";
import type { IdeaId } from "@/db/schema";
import { LENGTHS } from "@/features/ai/answer-lengths";
import type { JobHandler } from "@/features/jobs/job-runner";
import { loadIdea } from "./idea-store";

/** Null when the user named the idea, because then nothing may rename it. */
const loadUnnamed = async (db: Db, ideaId: IdeaId) => {
  const idea = await loadIdea(db, ideaId);
  return idea?.isTitleGenerated ? idea : null;
};

export const nameIdea: JobHandler = async ({ db, ideaId, ask }) => {
  const idea = await loadUnnamed(db, ideaId);
  if (!idea) return { found: 0, isWithoutModel: true };
  const { title } = await ask({
    name: "idea_title",
    schema: z.object({ title: z.string().describe(LENGTHS.ideaTitle) }),
    instructions: "Name this product idea, so that its author knows it again in a list.",
    context: idea.descriptionMarkdown,
    check: (answer) => (answer.title.trim() ? null : "The title is empty."),
  });
  // The user can rename the idea while the model works.
  if (!(await loadUnnamed(db, ideaId))) return { found: 0 };
  db.update("idea", { id: ideaId, title: title.trim().replace(/[.„“"]+$|^[„“"]+/g, "") });
  return { found: 1 };
};
