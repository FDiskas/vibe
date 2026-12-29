import { CheckIcon, ClipboardCheckIcon, SparklesIcon } from "lucide-react";
import { EmptyState } from "@/components/empty-state";
import { Button } from "@/components/ui/button";
import type { Idea, JobLog, Proposal, Question } from "@/db/rows";
import { useRequestJob } from "@/features/ai/use-request-job";
import { JobStatus, useJob } from "@/features/jobs/job-status";
import { ProposalPanel } from "./proposal-panel";
import { decisionsKeyOf, pendingProposal } from "./proposal-store";

interface PreciseSectionProps {
  readonly idea: Idea;
  readonly questions: ReadonlyArray<Question>;
  readonly proposals: ReadonlyArray<Proposal>;
  readonly jobs: ReadonlyArray<JobLog>;
}

export const PreciseSection = ({ idea, questions, proposals, jobs }: PreciseSectionProps) => {
  const requestJob = useRequestJob();
  const { isActive } = useJob(jobs, "precise-description");
  const proposal = pendingProposal(proposals, "precise");
  const currentKey = decisionsKeyOf(questions);
  const isConfirmed = proposals.some(
    ({ kind, status, decisionsKey }) =>
      kind === "precise" && status === "accepted" && decisionsKey === currentKey,
  );
  return (
    <div className="grid min-w-0 gap-3">
      <JobStatus jobs={jobs} kind="precise-description" />
      {proposal && (
        <ProposalPanel
          key={proposal.id}
          idea={idea}
          proposal={proposal}
          title="Paruoštas tikslus aprašymas"
          original={idea.descriptionMarkdown}
        />
      )}
      {!proposal && !isActive && (
        <EmptyState
          icon={isConfirmed ? CheckIcon : ClipboardCheckIcon}
          title={
            isConfirmed
              ? "Aprašymas patvirtintas ir atitinka visus sprendimus"
              : "Amber sujungs aprašymą ir sprendimus į vieną tikslų tekstą"
          }
        />
      )}
      <Button
        variant="outline"
        className="justify-self-start"
        disabled={isActive}
        onClick={() =>
          requestJob({
            kind: "precise-description",
            ideaId: idea.id,
            targetId: null,
          })
        }
      >
        <SparklesIcon />
        {proposal || isConfirmed ? "Paruošti iš naujo" : "Paruošti"}
      </Button>
    </div>
  );
};
