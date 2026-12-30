import type { Db } from "@/db/evolu";
import { loadIdeaRows } from "@/db/queries";
import type { IdeaId } from "@/db/schema";
import { openConflicts } from "@/features/consistency/open-conflicts";
import { confirm } from "@/lib/confirm";

/** Asks before an idea with known contradictions counts as ready. It never starts a check. */
export const confirmReady = async (db: Db, ideaId: IdeaId): Promise<boolean> => {
  const [questions, conflicts] = await Promise.all([
    loadIdeaRows(db, "question", ideaId),
    loadIdeaRows(db, "conflict", ideaId),
  ]);
  const count = openConflicts(conflicts, questions).length;
  if (count === 0) return true;
  return confirm({
    title: `Neišspręsti prieštaravimai: ${count}`,
    description: "Atverkite idėją ir išspręskite juos. Kitaip aprašyme gali likti abu teiginiai.",
    actionLabel: "Vis tiek perkelti",
  });
};
