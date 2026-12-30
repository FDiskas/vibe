import { ArrowRightIcon, CheckIcon, PencilIcon } from "lucide-react";
import { MarkdownView } from "@/components/markdown/markdown-view";
import { Button } from "@/components/ui/button";
import { JobStatus, useJob } from "@/features/jobs/job-status";
import { JOB_BUSY } from "@/features/jobs/job-view";
import { Generate } from "@/features/routing/generate";
import { StepFrame } from "../step-frame";
import { useWizard } from "../use-wizard";
import { useConfirmDescription } from "./use-confirm-description";

const TEXTS = {
  confirmed: { title: "Aprašymas patvirtintas", kicker: "Jis atitinka visus sprendimus." },
  outdated: {
    title: "Aprašymas paseno",
    kicker: "Po patvirtinimo sprendimai pasikeitė, todėl tekstas jų neatitinka.",
  },
  unprepared: {
    title: "Laikas parašyti tikslų aprašymą",
    kicker: "Amber sujungs jūsų mintį ir visus sprendimus į vieną tekstą.",
  },
  conflicting: {
    title: "Aprašymas dar negalutinis",
    kicker: "Sprendimai prieštarauja vienas kitam.",
  },
} as const;

/** The current text of the idea, when no new version waits for an answer. */
export const DescriptionText = ({ onEdit }: { readonly onEdit: () => void }) => {
  const confirmText = useConfirmDescription();
  const { rows, facts, isReview, goOn } = useWizard();
  const { idea, jobs } = rows;
  const job = useJob(jobs, "precise-description");
  const { description } = facts;
  const isConfirmed = description === "confirmed";
  const hasText = idea.descriptionMarkdown.trim() !== "";
  const generate = (
    <Generate
      kind="precise-description"
      ideaId={idea.id}
      label={
        isConfirmed
          ? "Parašyti iš naujo"
          : description === "outdated"
            ? "Atnaujinti aprašymą"
            : "Paruošti aprašymą"
      }
      primary={!isConfirmed}
      disabledReason={job.isActive ? JOB_BUSY : null}
    />
  );
  const keep = (
    <Button variant="ghost" onClick={() => confirmText(idea.descriptionMarkdown, null)}>
      <CheckIcon />
      Palikti kaip yra
    </Button>
  );
  const goNext = (
    <Button onClick={goOn}>
      Toliau
      <ArrowRightIcon />
    </Button>
  );
  const { title, kicker } = job.isActive
    ? { title: "Amber rašo aprašymą", kicker: "Kai baigs, galėsite jį patvirtinti arba pataisyti." }
    : TEXTS[description];
  const primary = isConfirmed || isReview ? goNext : job.isActive ? null : generate;
  return (
    <StepFrame
      title={title}
      kicker={kicker}
      primary={primary}
      secondary={!isConfirmed && !job.isActive && hasText && keep}
    >
      <JobStatus jobs={jobs} kind="precise-description" />
      <div className="grid min-w-0 gap-2 rounded-lg border p-4">
        <p className="text-xs font-medium text-muted-foreground">Dabartinis aprašymas</p>
        <MarkdownView markdown={idea.descriptionMarkdown} />
      </div>
      <div className="flex flex-wrap items-start gap-2">
        <Button variant="outline" onClick={onEdit}>
          <PencilIcon />
          Redaguoti
        </Button>
        {(isConfirmed || isReview) && !job.isActive && generate}
      </div>
    </StepFrame>
  );
};
