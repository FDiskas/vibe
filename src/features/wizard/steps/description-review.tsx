import { CheckIcon, PencilIcon } from "lucide-react";
import { MarkdownView } from "@/components/markdown/markdown-view";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import type { Proposal } from "@/db/rows";
import { ChangesView } from "@/features/description-diff/changes-view";
import { JobStatus, useJob } from "@/features/jobs/job-status";
import { JOB_BUSY } from "@/features/jobs/job-view";
import { Generate } from "@/features/routing/generate";
import { StepFrame } from "../step-frame";
import { useWizard } from "../use-wizard";
import { useConfirmDescription } from "./use-confirm-description";

interface DescriptionReviewProps {
  readonly proposal: Proposal;
  readonly onEdit: () => void;
}

/** Nothing changes in the idea until the user confirms the new text. */
export const DescriptionReview = ({ proposal, onEdit }: DescriptionReviewProps) => {
  const confirmText = useConfirmDescription();
  const { rows, facts } = useWizard();
  const { idea, jobs, proposals } = rows;
  const job = useJob(jobs, "precise-description");
  const isOutdated = proposal.decisionsKey !== null && proposal.decisionsKey !== facts.version;
  // Before the first confirmation the old text is only the rough idea, so its changes tell little.
  const hasPrevious = proposals.some(
    ({ kind, status }) => kind === "precise" && status === "accepted",
  );
  const renew = (
    <Generate
      kind="precise-description"
      ideaId={idea.id}
      label={isOutdated ? "Atnaujinti aprašymą" : "Parašyti iš naujo"}
      primary={isOutdated}
      disabledReason={job.isActive ? JOB_BUSY : null}
    />
  );
  const confirm = (
    <Button
      variant={isOutdated ? "ghost" : "default"}
      onClick={() => confirmText(proposal.bodyMarkdown, proposal)}
    >
      <CheckIcon />
      Patvirtinti
    </Button>
  );
  return (
    <StepFrame
      title={isOutdated ? "Aprašymas paseno" : "Ar aprašymas tikslus?"}
      kicker={
        isOutdated
          ? "Kol jis laukė, sprendimai pasikeitė."
          : "Amber parašė jį iš jūsų sprendimų. Pagal jį bus kuriamas produktas."
      }
      primary={isOutdated ? renew : confirm}
      secondary={
        <Button variant="ghost" onClick={onEdit}>
          <PencilIcon />
          Redaguoti
        </Button>
      }
    >
      <JobStatus jobs={jobs} kind="precise-description" />
      <Tabs defaultValue={hasPrevious ? "changes" : "result"} className="min-w-0">
        <TabsList>
          <TabsTrigger value="result">Naujas</TabsTrigger>
          <TabsTrigger value="changes">Pakeitimai</TabsTrigger>
          <TabsTrigger value="previous">Ankstesnis</TabsTrigger>
        </TabsList>
        <TabsContent value="result">
          <MarkdownView markdown={proposal.bodyMarkdown} />
        </TabsContent>
        <TabsContent value="changes">
          <ChangesView before={idea.descriptionMarkdown} after={proposal.bodyMarkdown} />
        </TabsContent>
        <TabsContent value="previous">
          <MarkdownView markdown={idea.descriptionMarkdown} />
        </TabsContent>
      </Tabs>
      <div className="flex">{isOutdated ? confirm : renew}</div>
    </StepFrame>
  );
};
