import { CheckIcon, ClipboardCheckIcon } from "lucide-react";
import { EmptyState } from "@/components/empty-state";
import type { Idea, JobLog, Proposal, Question } from "@/db/rows";
import { Generate } from "@/features/routing/generate";
import { JobStatus, useJob } from "@/features/jobs/job-status";
import { JOB_BUSY } from "@/features/jobs/job-view";
import { ProposalPanel } from "./proposal-panel";
import { isPreciseConfirmed, pendingProposal } from "./proposal-store";

interface PreciseSectionProps {
  readonly idea: Idea;
  readonly questions: ReadonlyArray<Question>;
  readonly proposals: ReadonlyArray<Proposal>;
  readonly jobs: ReadonlyArray<JobLog>;
}

export const PreciseSection = ({ idea, questions, proposals, jobs }: PreciseSectionProps) => {
  const { isActive, isVisible } = useJob(jobs, "precise-description");
  const proposal = pendingProposal(proposals, "precise");
  const isConfirmed = isPreciseConfirmed(proposals, questions);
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
      {!proposal && !isVisible && (
        <EmptyState
          icon={isConfirmed ? CheckIcon : ClipboardCheckIcon}
          title={
            isConfirmed
              ? "Aprašymas patvirtintas ir atitinka visus sprendimus"
              : "Amber sujungs aprašymą ir sprendimus į vieną tikslų tekstą"
          }
        />
      )}
      <Generate
        kind="precise-description"
        ideaId={idea.id}
        label={proposal || isConfirmed ? "Paruošti iš naujo" : "Paruošti"}
        disabledReason={isActive ? JOB_BUSY : null}
      />
    </div>
  );
};
