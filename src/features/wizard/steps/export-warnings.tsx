import { TriangleAlertIcon } from "lucide-react";
import type { ReactNode } from "react";
import { InlineMarkdown } from "@/components/markdown/inline-markdown";
import { Button } from "@/components/ui/button";
import { useEvolu } from "@/db/evolu";
import { describeWarning, type ExportWarning } from "@/features/export/build-export";
import { discardAcceptedPrompt } from "@/features/export/regeneration-job";
import { JobStatus, useJob } from "@/features/jobs/job-status";
import { JOB_BUSY } from "@/features/jobs/job-view";
import { Generate } from "@/features/routing/generate";
import { useWizard } from "../use-wizard";
import type { WizardStep } from "../wizard-step";

const FixButton = ({
  label,
  onClick,
}: {
  readonly label: string;
  readonly onClick: () => void;
}) => (
  <Button variant="outline" className="text-foreground" onClick={onClick}>
    {label}
  </Button>
);

/** What puts one warning right. No warning stands without its button. */
const Fix = ({ warning }: { readonly warning: ExportWarning }): ReactNode => {
  const db = useEvolu();
  const { rows, facts, goTo } = useWizard();
  const { idea, jobs } = rows;
  const check = useJob(jobs, "consistency");
  const go = (label: string, step: WizardStep) => (
    <FixButton label={label} onClick={() => goTo(step)} />
  );
  switch (warning.kind) {
    case "unconfirmed-description":
      return go(facts.description === "outdated" ? "Atnaujinti aprašymą" : "Patvirtinti aprašymą", {
        stage: "description",
      });
    case "context-phrase":
      return go("Pataisyti tekstą", { stage: "description" });
    case "no-technology":
      return go("Pasirinkti technologijas", { stage: "analysis" });
    case "analysis":
      return go("Peržiūrėti analizę", { stage: "analysis" });
    case "open-questions": {
      const question = facts.waiting[0] ?? facts.postponed[0];
      return question && go("Atsakyti", { stage: "questions", questionId: question.id });
    }
    case "conflict": {
      const conflict = facts.conflicts.find(({ statementA }) => statementA === warning.statementA);
      return conflict && go("Išspręsti", { stage: "conflicts", conflictId: conflict.id });
    }
    case "stale-prompt":
      return (
        <FixButton
          label="Naudoti tik aprašymą"
          onClick={() => discardAcceptedPrompt(db, idea.id)}
        />
      );
    case "unchecked-conflicts":
      return (
        <div className="text-foreground">
          <Generate
            kind="consistency"
            ideaId={idea.id}
            label="Patikrinti"
            disabledReason={check.isActive ? JOB_BUSY : null}
          />
        </div>
      );
  }
};

export const ExportWarnings = ({
  warnings,
}: {
  readonly warnings: ReadonlyArray<ExportWarning>;
}) => {
  const { jobs } = useWizard().rows;
  if (warnings.length === 0) return null;
  return (
    <section
      aria-label="Prieš eksportą"
      className="grid min-w-0 gap-1 rounded-lg bg-warning px-4 py-3 text-sm text-warning-foreground"
    >
      <h4 className="flex items-center gap-2 font-medium">
        <TriangleAlertIcon className="size-4 shrink-0" aria-hidden />
        Dar galite pataisyti ({warnings.length})
      </h4>
      <ul className="grid gap-1">
        {warnings.map((warning) => {
          const text = describeWarning(warning);
          return (
            <li key={text} className="flex flex-wrap items-center gap-x-3 gap-y-1 py-1">
              <InlineMarkdown
                markdown={text}
                className="min-w-40 flex-1 [overflow-wrap:anywhere]"
              />
              <Fix warning={warning} />
            </li>
          );
        })}
      </ul>
      <JobStatus jobs={jobs} kind="consistency" />
    </section>
  );
};
