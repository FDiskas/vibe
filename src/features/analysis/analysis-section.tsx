import { GlobeIcon, GlobeOffIcon, MicroscopeIcon, OctagonAlertIcon, PlayIcon } from "lucide-react";
import { EmptyState } from "@/components/empty-state";
import { InfoTip } from "@/components/info-tip";
import { MarkdownView } from "@/components/markdown/markdown-view";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useIdeaRows } from "@/db/queries";
import type { Idea, JobLog, Proposal } from "@/db/rows";
import { useRequestJob } from "@/features/ai/use-request-job";
import { JobStatus, useJob } from "@/features/jobs/job-status";
import { ProposalPanel } from "@/features/proposals/proposal-panel";
import { pendingProposal } from "@/features/proposals/proposal-store";
import { useAiSetup } from "@/features/settings/setting-store";
import { formatDateTime } from "@/lib/format";

interface AnalysisSectionProps {
  readonly idea: Idea;
  readonly jobs: ReadonlyArray<JobLog>;
  readonly proposals: ReadonlyArray<Proposal>;
}

export const AnalysisSection = ({ idea, jobs, proposals }: AnalysisSectionProps) => {
  const requestJob = useRequestJob();
  const setup = useAiSetup();
  const report = useIdeaRows("analysisReport", idea.id).at(-1);
  const { isActive, isVisible } = useJob(jobs, "analysis");
  const proposal = pendingProposal(proposals, "export");
  return (
    <div className="grid min-w-0 gap-4">
      <div className="flex flex-wrap items-center gap-1">
        <Button
          variant={report ? "outline" : "default"}
          disabled={isActive}
          onClick={() => requestJob({ kind: "analysis", ideaId: idea.id, targetId: null })}
        >
          <PlayIcon />
          {report ? "Analizuoti iš naujo" : "Pradėti"}
        </Button>
        <InfoTip text="Amber patikrins, ar idėją įmanoma įgyvendinti, kokios yra išorinių paslaugų ribos ir ar eksportas aiškus pašaliniam. Analizė nebūtina." />
        {setup && !setup.capabilities.webSearch && (
          <span className="text-sm text-muted-foreground">
            Pasirinktas modelis neieško internete
          </span>
        )}
      </div>
      <JobStatus jobs={jobs} kind="analysis" />
      {!report && !isVisible && <EmptyState icon={MicroscopeIcon} title="Analizės dar nebuvo" />}
      {report?.blockersMarkdown && (
        <Alert variant="destructive">
          <OctagonAlertIcon />
          <AlertTitle>Kliūtys</AlertTitle>
          <AlertDescription>
            <MarkdownView markdown={report.blockersMarkdown} />
          </AlertDescription>
        </Alert>
      )}
      {report && (
        <article className="grid min-w-0 gap-2">
          <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
            <time dateTime={report.createdAt}>{formatDateTime(report.createdAt)}</time>
            <Badge variant="secondary">
              {report.webSearchEnabled ? <GlobeIcon /> : <GlobeOffIcon />}
              {report.webSearchEnabled ? "Su paieška internete" : "Be paieškos internete"}
            </Badge>
          </div>
          <MarkdownView markdown={report.reportMarkdown} />
        </article>
      )}
      {proposal && (
        <ProposalPanel
          key={proposal.id}
          idea={idea}
          proposal={proposal}
          title="Siūlomas pataisytas eksporto tekstas"
          original={idea.descriptionMarkdown}
        />
      )}
    </div>
  );
};
