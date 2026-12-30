import { useEvolu } from "@/db/evolu";
import type { Proposal } from "@/db/rows";
import { moveToReady } from "@/features/automation/settle";
import { acceptProposal, confirmDescription } from "@/features/proposals/proposal-store";
import { useWizard } from "../use-wizard";

/** The user confirms a text for the decisions of now, and the idea counts as ready. */
export const useConfirmDescription = () => {
  const db = useEvolu();
  const { rows, facts, goToNext } = useWizard();
  const { idea } = rows;
  return async (bodyMarkdown: string, proposal: Proposal | null): Promise<void> => {
    const confirmed = { bodyMarkdown, decisionsKey: facts.version };
    if (proposal) acceptProposal(db, idea, { proposal, ...confirmed });
    else confirmDescription(db, idea, confirmed);
    goToNext();
    const isAnswered = facts.waiting.length + facts.postponed.length === 0;
    if (isAnswered && (idea.status === "idea" || idea.status === "questions"))
      await moveToReady(db, idea);
  };
};
