import { CircleCheckIcon } from "lucide-react";
import type { Idea, Proposal, Question } from "@/db/rows";
import { ProposalPanel } from "./proposal-panel";
import { isPreciseConfirmed, pendingProposal } from "./proposal-store";

interface PreciseSectionProps {
  readonly idea: Idea;
  readonly questions: ReadonlyArray<Question>;
  readonly proposals: ReadonlyArray<Proposal>;
}

/** After a confirmation the description itself is the precise one, so a single line says so. */
export const PreciseSection = ({ idea, questions, proposals }: PreciseSectionProps) => {
  const proposal = pendingProposal(proposals, "precise");
  if (proposal)
    return (
      <ProposalPanel
        key={proposal.id}
        idea={idea}
        proposal={proposal}
        title="Paruoštas tikslus aprašymas"
        original={idea.descriptionMarkdown}
      />
    );
  if (idea.status !== "ready") return null;
  return isPreciseConfirmed(proposals, questions) ? (
    <p className="flex items-center gap-2 text-sm text-muted-foreground">
      <CircleCheckIcon className="size-4 shrink-0 text-primary" aria-hidden />
      Aprašymas patvirtintas ir atitinka visus sprendimus
    </p>
  ) : (
    <p className="text-sm text-pretty text-muted-foreground">
      Tikslus aprašymas dar neparuoštas. Jį paruošite meniu „Daugiau veiksmų“.
    </p>
  );
};
