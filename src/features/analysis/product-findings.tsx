import { GlobeIcon, GlobeOffIcon, OctagonAlertIcon } from "lucide-react";
import { MarkdownView } from "@/components/markdown/markdown-view";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import type { AnalysisReport, Idea, Proposal } from "@/db/rows";
import { ProposalPanel } from "@/features/proposals/proposal-panel";
import { formatDateTime } from "@/lib/format";

interface ProductFindingsProps {
  readonly idea: Idea;
  readonly report: AnalysisReport;
  readonly correction: Proposal | null;
}

export const ProductFindings = ({ idea, report, correction }: ProductFindingsProps) => (
  <div className="grid min-w-0 gap-4">
    {report.blockersMarkdown && (
      <Alert variant="destructive">
        <OctagonAlertIcon />
        <AlertTitle>Kliūtys</AlertTitle>
        <AlertDescription>
          <MarkdownView markdown={report.blockersMarkdown} />
        </AlertDescription>
      </Alert>
    )}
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
    {correction && (
      <ProposalPanel
        key={correction.id}
        idea={idea}
        proposal={correction}
        title="Siūlomas pataisytas eksporto tekstas"
        original={idea.descriptionMarkdown}
      />
    )}
  </div>
);
