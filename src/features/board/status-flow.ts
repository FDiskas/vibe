import type { Db } from "@/db/evolu";
import { loadIdeaRows } from "@/db/queries";
import type { Idea } from "@/db/rows";
import { consistencyStateOf } from "@/features/consistency/consistency-freshness";
import { openConflicts } from "@/features/consistency/open-conflicts";
import { loadAiSetup } from "@/features/settings/setting-store";
import { confirm } from "@/lib/confirm";

/** Moving a card must never incur a charge. Keep manual boards usable without a provider. */
export async function confirmReady(db: Db, idea: Idea) {
  if (!(await loadAiSetup(db))) return true;
  const [questions, glossary, jobs, conflicts] = await Promise.all([
    loadIdeaRows(db, "question", idea.id),
    loadIdeaRows(db, "glossaryTerm", idea.id),
    loadIdeaRows(db, "jobLog", idea.id),
    loadIdeaRows(db, "conflict", idea.id),
  ]);
  if (
    consistencyStateOf({ idea, questions, glossary }, jobs) === "fresh" &&
    openConflicts(conflicts, questions).length === 0
  )
    return true;
  return confirm({
    title: "Galutinė patikra neatlikta arba yra prieštaravimų",
    description:
      "Idėjos skiltyje „Prieštaravimai“ galite paleisti galutinę patikrą. Keičiant būseną DI nepaleidžiamas.",
    actionLabel: "Vis tiek perkelti",
  });
}
