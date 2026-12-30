import { FileOutputIcon, HammerIcon, ListChecksIcon } from "lucide-react";
import { Disclosure } from "@/components/disclosure";
import { Button } from "@/components/ui/button";
import { JobStatus, useJob } from "@/features/jobs/job-status";
import { JOB_BUSY } from "@/features/jobs/job-view";
import { isPreciseConfirmed } from "@/features/proposals/description-state";
import { OwnQuestionButton } from "@/features/questions/manual-question-dialog";
import { Generate } from "@/features/routing/generate";
import { DriftNotes } from "@/features/wording-drift/drift-notes";
import { DRIFT_NEEDS_CONFIRMED, latestDrift } from "@/features/wording-drift/latest-drift";
import type { WizardStep } from "@/features/wizard/wizard-step";
import type { JobKind } from "@/shared/statuses";
import type { IdeaScreenRows } from "./use-idea-rows";

interface ExtraActionsProps {
  readonly rows: IdeaScreenRows;
  readonly onOpenStep: (step: WizardStep) => void;
}

const AiAction = ({
  rows: { idea, jobs },
  kind,
  label,
  disabledReason = null,
}: Pick<ExtraActionsProps, "rows"> & {
  readonly kind: JobKind;
  readonly label: string;
  readonly disabledReason?: string | null;
}) => {
  const { isActive } = useJob(jobs, kind);
  return (
    <div className="grid min-w-0 gap-1">
      <Generate
        kind={kind}
        ideaId={idea.id}
        label={label}
        disabledReason={isActive ? JOB_BUSY : disabledReason}
      />
      <JobStatus jobs={jobs} kind={kind} />
    </div>
  );
};

/** What the path does not ask for, but the user may want. Every price stands on its button. */
export const ExtraActions = ({ rows, onOpenStep }: ExtraActionsProps) => {
  const { idea, proposals, questions } = rows;
  const isConfirmed = isPreciseConfirmed(proposals, questions);
  return (
    <Disclosure title="Kiti veiksmai" data-fold="actions">
      <div className="grid min-w-0 justify-items-start gap-2 pt-1 pl-6">
        <Button variant="outline" onClick={() => onOpenStep({ stage: "analysis" })}>
          <ListChecksIcon />
          Analizė ir technologijos
        </Button>
        <Button variant="outline" onClick={() => onOpenStep({ stage: "export" })}>
          <FileOutputIcon />
          Eksportuoti
        </Button>
        <Button variant="outline" onClick={() => onOpenStep({ stage: "build" })}>
          <HammerIcon />
          Įgyvendinimas ir patikra
        </Button>
        <AiAction rows={rows} kind="question-generation" label="Ieškoti dar vieno klausimo" />
        <AiAction rows={rows} kind="question-batch" label="Paruošti kelis klausimus" />
        <AiAction rows={rows} kind="consistency" label="Tikrinti prieštaravimus" />
        <AiAction
          rows={rows}
          kind="wording-drift"
          label="Tikrinti aprašymo formuluotes"
          disabledReason={isConfirmed ? null : DRIFT_NEEDS_CONFIRMED}
        />
        {isConfirmed && <DriftNotes differences={latestDrift(rows)} />}
        <OwnQuestionButton ideaId={idea.id} />
      </div>
    </Disclosure>
  );
};
