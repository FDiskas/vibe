import {
  CpuIcon,
  HammerIcon,
  ListChecksIcon,
  MessagesSquareIcon,
  MicroscopeIcon,
  ScrollTextIcon,
} from "lucide-react";
import { AnalysisSection } from "@/features/analysis/analysis-section";
import { ConflictHistory } from "@/features/consistency/conflict-history";
import { groupConflicts } from "@/features/consistency/open-conflicts";
import { GlossarySection } from "@/features/glossary/glossary-section";
import { JobLogList } from "@/features/jobs/job-log-list";
import { pendingProposal } from "@/features/proposals/proposal-store";
import { InternalTools } from "@/features/routing/internal-tools";
import { countPending } from "@/features/technology/item-state";
import { VerificationSection } from "@/features/verification/verification-section";
import { DiscussionSection } from "./discussion-section";
import { FoldSection, type FoldName } from "./fold-section";
import { ImplementationSection } from "./implementation-section";
import type { IdeaScreenRows } from "./use-idea-rows";

/** What the user opened or closed by hand. Without a choice each part has its own default. */
export type FoldChoices = Partial<Record<FoldName, boolean | undefined>>;

interface IdeaFoldsProps {
  readonly rows: IdeaScreenRows;
  readonly choices: FoldChoices;
  readonly onChoose: (name: FoldName, isOpen: boolean | undefined) => void;
}

const countNote = (label: string, count: number): string | null =>
  count > 0 ? `${label}: ${count}` : null;

export const IdeaFolds = ({ rows, choices, onChoose }: IdeaFoldsProps) => {
  const { idea, items, comments, proposals, questions, glossary, conflicts } = rows;
  const report = rows.reports.at(-1);
  const { closed } = groupConflicts(conflicts, questions);
  const isBuildable = idea.status === "ready" || idea.status === "done";
  const waiting = items.filter(({ status }) => status === "waiting").length;
  const hasDescriptionProposal = pendingProposal(proposals, "description") !== null;
  const fold = (name: FoldName, isOpenAtFirst = false) => ({
    name,
    isOpen: choices[name] ?? isOpenAtFirst,
    onOpenChange: (isOpen: boolean) => onChoose(name, isOpen),
  });
  return (
    <div className="divide-y border-y">
      {report && (
        <FoldSection
          {...fold("analysis", idea.status === "ready" && report.reviewedAt === null)}
          title="Patikros rezultatai"
          icon={MicroscopeIcon}
          note={
            report.reviewedAt === null
              ? "Dar neperžiūrėta"
              : countNote("Laukia technologijų", countPending(rows.technologyItems))
          }
        >
          <AnalysisSection
            {...rows}
            report={report}
            onReviewed={() => onChoose("analysis", undefined)}
          />
        </FoldSection>
      )}
      <FoldSection
        {...fold(
          "discussion",
          idea.status === "idea" && (comments.length > 0 || hasDescriptionProposal),
        )}
        title="Aptarimas"
        icon={MessagesSquareIcon}
        note={
          hasDescriptionProposal ? "Yra siūlomas aprašymas" : countNote("Žinutės", comments.length)
        }
      >
        <DiscussionSection {...rows} />
      </FoldSection>
      {(isBuildable || idea.implementationUrl || idea.implementationNotes) && (
        <FoldSection {...fold("implementation")} title="Įgyvendinimas" icon={HammerIcon}>
          <ImplementationSection idea={idea} />
        </FoldSection>
      )}
      {(isBuildable || items.length > 0) && (
        <FoldSection
          {...fold("verification")}
          title="Patikra"
          icon={ListChecksIcon}
          note={idea.isArchived ? null : countNote("Laukia", waiting)}
        >
          <VerificationSection {...rows} />
        </FoldSection>
      )}
      <FoldSection {...fold("context")} title="Vidinis kontekstas" icon={CpuIcon}>
        <h4 className="text-sm font-semibold">Žodynas</h4>
        <GlossarySection ideaId={idea.id} glossary={glossary} />
        <ConflictHistory conflicts={closed} rows={{ questions, glossary }} />
        <h4 className="text-sm font-semibold">DI pagalbiniai duomenys</h4>
        <InternalTools {...rows} />
      </FoldSection>
      <FoldSection {...fold("logs")} title="DI darbų žurnalas" icon={ScrollTextIcon}>
        <JobLogList jobs={rows.jobs} />
      </FoldSection>
    </div>
  );
};
