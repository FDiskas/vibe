import { OctagonAlertIcon } from "lucide-react";
import { Disclosure } from "@/components/disclosure";
import { InlineMarkdown } from "@/components/markdown/inline-markdown";
import { MarkdownView } from "@/components/markdown/markdown-view";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import type { AnalysisReport } from "@/db/rows";
import { formatDateTime } from "@/lib/format";
import { splitReport, type AnalysisFinding } from "./findings";

const FindingCard = ({ finding }: { readonly finding: AnalysisFinding }) => (
  <li className="grid min-w-0 gap-1 rounded-lg border p-3 text-sm [overflow-wrap:anywhere]">
    {finding.title && (
      <h4 className="font-medium">
        <InlineMarkdown markdown={finding.title} />
      </h4>
    )}
    {finding.hasMore ? (
      <>
        <p className="text-muted-foreground">{finding.gist}</p>
        <Disclosure title="Plačiau">
          <MarkdownView markdown={finding.bodyMarkdown} />
        </Disclosure>
      </>
    ) : (
      <MarkdownView markdown={finding.bodyMarkdown} className="text-muted-foreground" />
    )}
  </li>
);

const Blockers = ({ title, markdown }: { readonly title: string; readonly markdown: string }) => (
  <Alert variant="destructive">
    <OctagonAlertIcon />
    <AlertTitle>{title}</AlertTitle>
    <AlertDescription>
      <MarkdownView markdown={markdown} />
    </AlertDescription>
  </Alert>
);

/** What stops the product comes first, then each finding on its own card. */
export const FindingCards = ({ report }: { readonly report: AnalysisReport }) => (
  <section aria-label="Išvados" className="grid min-w-0 gap-3">
    {report.blockersMarkdown && <Blockers title="Kliūtys" markdown={report.blockersMarkdown} />}
    {report.technologyBlockersMarkdown && (
      <Blockers title="Technologijų kliūtys" markdown={report.technologyBlockersMarkdown} />
    )}
    <ul className="grid min-w-0 gap-2">
      {splitReport(report.reportMarkdown).map((finding, index) => (
        <FindingCard key={index} finding={finding} />
      ))}
    </ul>
    {report.technologyMarkdown && (
      <Disclosure title="Patikrintos jūsų pasirinktos technologijos">
        <MarkdownView markdown={report.technologyMarkdown} />
      </Disclosure>
    )}
    <p className="text-xs text-muted-foreground">
      <time dateTime={report.createdAt}>{formatDateTime(report.createdAt)}</time>
      {report.webSearchEnabled ? " · su paieška internete" : " · be paieškos internete"}
    </p>
  </section>
);
