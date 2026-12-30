import { ChoiceCards } from "@/components/choice-cards";
import { Disclosure } from "@/components/disclosure";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import {
  CONTENT_TEXTS,
  EXPORT_CONTENTS,
  EXPORT_FORMATS,
  FORMAT_TEXTS,
  type ExportContent,
  type ExportFormat,
} from "@/features/export/export-content";
import { JobStatus, useJob } from "@/features/jobs/job-status";
import { JOB_BUSY } from "@/features/jobs/job-view";
import { Generate } from "@/features/routing/generate";
import { useWizard } from "../use-wizard";

export interface ExportVariant {
  readonly content: ExportContent;
  readonly format: ExportFormat;
  readonly includesWarnings: boolean;
}

export const DEFAULT_VARIANT: ExportVariant = {
  content: "task",
  format: "md",
  includesWarnings: false,
};

interface ExportVariantsProps {
  readonly variant: ExportVariant;
  readonly onChange: (variant: ExportVariant) => void;
  readonly hasImages: boolean;
  readonly hasWarnings: boolean;
}

/** Most people never need these, so they wait behind one line. */
export const ExportVariants = ({
  variant,
  onChange,
  hasImages,
  hasWarnings,
}: ExportVariantsProps) => {
  const { idea, jobs } = useWizard().rows;
  const regeneration = useJob(jobs, "export-regeneration");
  const formats = EXPORT_FORMATS.filter((format) => format !== "zip" || hasImages);
  return (
    <Disclosure title="Kiti variantai">
      <div className="grid min-w-0 gap-4 pt-1">
        <h4 className="text-sm font-semibold">Turinys</h4>
        <ChoiceCards
          legend="Turinys"
          choices={EXPORT_CONTENTS.map((id) => ({
            id,
            ...CONTENT_TEXTS[id],
            recommendation: id === "task" ? "agentui nieko netrūks" : null,
          }))}
          value={variant.content}
          onChange={(id) =>
            onChange({
              ...variant,
              content: EXPORT_CONTENTS.find((each) => each === id) ?? "task",
            })
          }
        />
        <h4 className="text-sm font-semibold">Formatas</h4>
        <ChoiceCards
          legend="Formatas"
          choices={formats.map((id) => ({
            id,
            ...FORMAT_TEXTS[id],
            recommendation: id === "md" ? "jį supranta ir žmonės, ir agentai" : null,
          }))}
          value={variant.format}
          onChange={(id) =>
            onChange({ ...variant, format: formats.find((each) => each === id) ?? "md" })
          }
        />
        {hasWarnings && (
          <Label className="min-h-11 cursor-pointer">
            <Checkbox
              checked={variant.includesWarnings}
              onCheckedChange={(checked) =>
                onChange({ ...variant, includesWarnings: checked === true })
              }
            />
            Įtraukti įspėjimus į failą
          </Label>
        )}
        <JobStatus jobs={jobs} kind="export-regeneration" />
        <Generate
          kind="export-regeneration"
          ideaId={idea.id}
          label="Sudaryti ir patikrinti iš naujo"
          disabledReason={regeneration.isActive ? JOB_BUSY : null}
        />
      </div>
    </Disclosure>
  );
};
