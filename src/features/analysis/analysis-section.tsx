import { CheckIcon } from "lucide-react";
import type { ReactNode } from "react";
import { Disclosure } from "@/components/disclosure";
import { Button } from "@/components/ui/button";
import { useEvolu } from "@/db/evolu";
import type { AnalysisReport, Idea, JobLog, Proposal, Question, TechnologyItem } from "@/db/rows";
import { nowIso } from "@/db/values";
import { useJob } from "@/features/jobs/job-status";
import { JOB_BUSY } from "@/features/jobs/job-view";
import { pendingProposal } from "@/features/proposals/proposal-store";
import { Generate } from "@/features/routing/generate";
import { useAiSetup } from "@/features/settings/setting-store";
import { TechnologySection } from "@/features/technology/technology-section";
import { ProductFindings } from "./product-findings";

interface FindingsBlockProps {
  readonly title: string;
  readonly children: ReactNode;
}

const FindingsBlock = ({ title, children }: FindingsBlockProps) => (
  <section aria-label={title} className="grid min-w-0 gap-3">
    <h4 className="text-base font-semibold">{title}</h4>
    {children}
  </section>
);

interface AnalysisSectionProps {
  readonly idea: Idea;
  readonly report: AnalysisReport;
  readonly questions: ReadonlyArray<Question>;
  readonly jobs: ReadonlyArray<JobLog>;
  readonly proposals: ReadonlyArray<Proposal>;
  readonly technologyItems: ReadonlyArray<TechnologyItem>;
  readonly onReviewed: () => void;
}

const RunAgain = ({
  idea,
  jobs,
  technologyItems,
}: Pick<AnalysisSectionProps, "idea" | "jobs" | "technologyItems">) => {
  const setup = useAiSetup();
  const analysis = useJob(jobs, "analysis");
  const technology = useJob(jobs, "technology");
  const disabledReason = analysis.isActive || technology.isActive ? JOB_BUSY : null;
  return (
    <Disclosure title="Tikrinti iš naujo arba siūlyti kitas technologijas">
      <div className="grid gap-3 pt-1">
        {setup && !setup.capabilities.webSearch && (
          <p className="text-sm text-muted-foreground">Pasirinktas modelis neieško internete</p>
        )}
        <Generate
          kind="analysis"
          ideaId={idea.id}
          label="Patikrinti iš naujo"
          disabledReason={disabledReason}
        />
        <Generate
          kind="technology"
          ideaId={idea.id}
          label={technologyItems.length > 0 ? "Siūlyti kitą variantą" : "Siūlyti technologijas"}
          disabledReason={disabledReason}
        />
      </div>
    </Disclosure>
  );
};

/** The stored result of the last check. Reading it again costs nothing. */
export const AnalysisSection = (props: AnalysisSectionProps) => {
  const { idea, report, questions, proposals, technologyItems, onReviewed } = props;
  const db = useEvolu();
  const markReviewed = (): void => {
    db.update("analysisReport", { id: report.id, reviewedAt: nowIso() });
    onReviewed();
  };
  return (
    <>
      <FindingsBlock title="Produkto išvados">
        <ProductFindings
          idea={idea}
          report={report}
          correction={pendingProposal(proposals, "export")}
        />
      </FindingsBlock>
      <FindingsBlock title="Technologijos">
        <TechnologySection report={report} items={technologyItems} questions={questions} />
      </FindingsBlock>
      {report.reviewedAt === null && (
        <Button variant="outline" className="justify-self-start" onClick={markReviewed}>
          <CheckIcon />
          Peržiūrėjau
        </Button>
      )}
      <RunAgain {...props} />
    </>
  );
};
