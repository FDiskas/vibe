import { CircleCheckIcon } from "lucide-react";
import type { Conflict, Idea, JobLog, Proposal, Question } from "@/db/rows";
import { ConflictMark, type OpenConflicts } from "@/features/consistency/conflict-mark";
import { DriftNotes } from "@/features/wording-drift/drift-notes";
import { latestDrift } from "@/features/wording-drift/latest-drift";
import { descriptionStateOf, type DescriptionState } from "./description-state";
import { ProposalPanel } from "./proposal-panel";
import { pendingProposal } from "./proposal-store";

const STATE_TEXTS: Record<DescriptionState, string> = {
  conflicting: "Kol sprendimai prieštarauja vienas kitam, aprašymas negalutinis.",
  confirmed: "Aprašymas patvirtintas ir atitinka visus sprendimus",
  outdated:
    "Sprendimai pasikeitė po patvirtinimo. Aprašymą iš naujo paruošite meniu „Daugiau veiksmų“.",
  unprepared: "Tikslus aprašymas dar neparuoštas. Jį paruošite meniu „Daugiau veiksmų“.",
};

interface PreciseSectionProps {
  readonly idea: Idea;
  readonly questions: ReadonlyArray<Question>;
  readonly proposals: ReadonlyArray<Proposal>;
  readonly conflicts: ReadonlyArray<Conflict>;
  readonly jobs: ReadonlyArray<JobLog>;
  readonly onOpenConflicts: OpenConflicts;
}

/** After a confirmation the description itself is the precise one, so a single line says so. */
export const PreciseSection = ({ onOpenConflicts, ...rows }: PreciseSectionProps) => {
  const { idea, proposals } = rows;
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
  const state = descriptionStateOf(rows);
  const isConfirmed = state === "confirmed";
  return (
    <>
      <div
        data-description-state={state}
        className="flex flex-wrap items-center gap-2 text-sm text-pretty text-muted-foreground"
      >
        {isConfirmed && <CircleCheckIcon className="size-4 shrink-0 text-primary" aria-hidden />}
        <p>{STATE_TEXTS[state]}</p>
        {state === "conflicting" && (
          <ConflictMark label="Peržiūrėti prieštaravimus" onOpen={onOpenConflicts} />
        )}
      </div>
      {isConfirmed && <DriftNotes differences={latestDrift(rows)} />}
    </>
  );
};
