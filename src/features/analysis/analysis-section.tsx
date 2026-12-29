import { MicroscopeIcon } from "lucide-react";
import type { ReactNode } from "react";
import { EmptyState } from "@/components/empty-state";
import { InfoTip } from "@/components/info-tip";
import type { AnalysisReport, Idea, JobLog, Proposal, Question, TechnologyItem } from "@/db/rows";
import { JobStatus, useJob } from "@/features/jobs/job-status";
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
  <section aria-label={title} className="grid min-w-0 gap-3 border-t pt-4">
    <h4 className="text-base font-semibold">{title}</h4>
    {children}
  </section>
);

interface AnalysisSectionProps {
  readonly idea: Idea;
  readonly questions: ReadonlyArray<Question>;
  readonly jobs: ReadonlyArray<JobLog>;
  readonly proposals: ReadonlyArray<Proposal>;
  readonly reports: ReadonlyArray<AnalysisReport>;
  readonly technologyItems: ReadonlyArray<TechnologyItem>;
}

export const AnalysisSection = (props: AnalysisSectionProps) => {
  const { idea, questions, jobs, proposals, reports, technologyItems } = props;
  const setup = useAiSetup();
  const report = reports.at(-1);
  const { isActive, isVisible } = useJob(jobs, "analysis");
  const technology = useJob(jobs, "technology");
  return (
    <div className="grid min-w-0 gap-4">
      <div className="flex flex-wrap items-center gap-1">
        <Generate
          kind="analysis"
          ideaId={idea.id}
          label={report ? "Analizuoti iš naujo" : "Pradėti"}
          primary={!report}
          disabledReason={isActive || technology.isActive ? JOB_BUSY : null}
        />
        <InfoTip text="Amber patikrins, ar idėją įmanoma įgyvendinti, kokios yra išorinių paslaugų ribos ir ar eksportas aiškus pašaliniam. Tada patikrins jūsų nurodytas technologijas arba pasiūlys, kokias rinktis. Analizė nebūtina." />
        {setup && !setup.capabilities.webSearch && (
          <span className="text-sm text-muted-foreground">
            Pasirinktas modelis neieško internete
          </span>
        )}
      </div>
      <JobStatus jobs={jobs} kind="analysis" />
      {!report && !isVisible && <EmptyState icon={MicroscopeIcon} title="Analizės dar nebuvo" />}
      {report && (
        <>
          <FindingsBlock title="Produkto išvados">
            <ProductFindings
              idea={idea}
              report={report}
              correction={pendingProposal(proposals, "export")}
            />
          </FindingsBlock>
          <FindingsBlock title="Technologijos">
            <TechnologySection
              report={report}
              items={technologyItems}
              questions={questions}
              jobs={jobs}
            />
          </FindingsBlock>
        </>
      )}
    </div>
  );
};
