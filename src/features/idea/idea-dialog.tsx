import {
  BookOpenIcon,
  CircleHelpIcon,
  ClipboardCheckIcon,
  CoinsIcon,
  CpuIcon,
  FileTextIcon,
  HammerIcon,
  ListChecksIcon,
  MicroscopeIcon,
  ScrollTextIcon,
  SearchXIcon,
  TriangleAlertIcon,
} from "lucide-react";
import { Suspense, useState, type ReactNode } from "react";
import { boardPath, navigate } from "@/app/router";
import { EmptyState } from "@/components/empty-state";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { Skeleton } from "@/components/ui/skeleton";
import { useAllRows, useIdeaRows } from "@/db/queries";
import type { Idea } from "@/db/rows";
import type { IdeaId } from "@/db/schema";
import { AnalysisSection } from "@/features/analysis/analysis-section";
import { useMoveIdea } from "@/features/board/use-idea-actions";
import { ConflictsSection } from "@/features/consistency/conflicts-section";
import { openConflicts } from "@/features/consistency/open-conflicts";
import { IdeaCosts } from "@/features/costs/cost-view";
import { totalOf } from "@/features/costs/ledger";
import { GlossarySection } from "@/features/glossary/glossary-section";
import { DownloadBar } from "@/features/local/download-bar";
import { AutomaticJobs } from "@/features/jobs/automatic-jobs";
import { JobLogList } from "@/features/jobs/job-log-list";
import { PreciseSection } from "@/features/proposals/precise-section";
import { QuestionsSection } from "@/features/questions/questions-section";
import { InternalTools } from "@/features/routing/internal-tools";
import { countPending } from "@/features/technology/item-state";
import { VerificationSection } from "@/features/verification/verification-section";
import { needsVerification } from "@/shared/statuses";
import { DescriptionSection } from "./description-section";
import { DiscussionSection } from "./discussion-section";
import { IdeaHeader } from "./idea-header";
import { firstSection, type IdeaSection } from "./idea-sections";
import { ImplementationSection } from "./implementation-section";
import { SectionBlock } from "./section-block";
import { SectionPicker, SectionSidebar, type SectionEntry } from "./section-nav";

interface SectionView extends SectionEntry {
  readonly content: ReactNode;
}

const countNote = (label: string, count: number): string | null =>
  count > 0 ? `${label}: ${count}` : null;

const useSections = (idea: Idea) => {
  const questions = useIdeaRows("question", idea.id);
  const glossary = useIdeaRows("glossaryTerm", idea.id);
  const conflicts = useIdeaRows("conflict", idea.id);
  const items = useIdeaRows("verificationItem", idea.id);
  const attachments = useIdeaRows("attachment", idea.id);
  const proposals = useIdeaRows("proposal", idea.id);
  const jobs = useIdeaRows("jobLog", idea.id);
  const reports = useIdeaRows("analysisReport", idea.id);
  const technologyItems = useIdeaRows("technologyItem", idea.id);
  const rows = { idea, questions, glossary, conflicts, attachments, proposals, jobs, reports };
  const openConflictCount = openConflicts(conflicts, questions).length;

  const views: Record<IdeaSection, SectionView> = {
    overview: {
      title: "Aprašymas ir aptarimas",
      icon: FileTextIcon,
      content: (
        <>
          <DescriptionSection idea={idea} attachments={attachments} />
          <DiscussionSection {...rows} />
        </>
      ),
    },
    questions: {
      title: "Klausimai",
      icon: CircleHelpIcon,
      note: countNote("Atviri", questions.filter(({ status }) => status === "open").length),
      content: <QuestionsSection {...rows} />,
    },
    conflicts: {
      title: "Prieštaravimai",
      icon: TriangleAlertIcon,
      note: countNote("Atviri", openConflictCount),
      content: <ConflictsSection {...rows} />,
    },
    precise: {
      title: "Tikslus aprašymas",
      icon: ClipboardCheckIcon,
      content: <PreciseSection {...rows} />,
    },
    analysis: {
      title: "Analizė",
      icon: MicroscopeIcon,
      note: countNote("Laukia", countPending(technologyItems)),
      content: <AnalysisSection {...rows} technologyItems={technologyItems} />,
    },
    implementation: {
      title: "Įgyvendinimas",
      icon: HammerIcon,
      content: <ImplementationSection idea={idea} />,
    },
    verification: {
      title: "Patikra",
      icon: ListChecksIcon,
      note: needsVerification(idea.status)
        ? countNote("Laukia", items.filter(({ status }) => status === "waiting").length)
        : null,
      content: <VerificationSection {...rows} items={items} />,
    },
    glossary: {
      title: "Žodynas",
      icon: BookOpenIcon,
      note: countNote("Iš viso", glossary.length),
      content: <GlossarySection ideaId={idea.id} glossary={glossary} />,
    },
    costs: {
      title: "DI išlaidos",
      icon: CoinsIcon,
      note: totalOf(jobs),
      content: <IdeaCosts jobs={jobs} questions={questions} />,
    },
    tools: { title: "Vidinis DI kontekstas", icon: CpuIcon, content: <InternalTools {...rows} /> },
    logs: {
      title: "Fono darbų logai",
      icon: ScrollTextIcon,
      content: <JobLogList jobs={jobs} />,
    },
  };
  return { rows, views, hasConflicts: openConflictCount > 0 };
};

type Sections = ReturnType<typeof useSections>;

const IdeaSections = ({ rows, views, hasConflicts }: Sections) => {
  const { idea, jobs } = rows;
  // The section stays put while the user works. Only a new status opens another one.
  const [current, setCurrent] = useState(() => firstSection(idea.status, hasConflicts));
  const { title, content } = views[current];
  const nav = { entries: views, jobs, current, onOpen: setCurrent };
  return (
    <div className="flex min-h-0 min-w-0 flex-1 flex-col md:flex-row">
      <SectionPicker {...nav} />
      <SectionSidebar {...nav} />
      <div
        key={current}
        data-section={current}
        className="min-h-0 min-w-0 flex-1 overflow-x-hidden overflow-y-auto"
      >
        <AutomaticJobs jobs={jobs} />
        <div className="grid min-w-0 gap-8 px-4 pt-3 pb-10 sm:px-6">
          {/* A section that still loads its rows must not hide the whole dialog. */}
          <Suspense fallback={<Skeleton className="h-24 w-full" />}>
            {current === "overview" ? (
              content
            ) : (
              <SectionBlock title={title}>{content}</SectionBlock>
            )}
          </Suspense>
        </div>
      </div>
    </div>
  );
};

const IdeaDetail = ({
  idea,
  ideas,
}: {
  readonly idea: Idea;
  readonly ideas: ReadonlyArray<Idea>;
}) => {
  const sections = useSections(idea);
  const moveIdea = useMoveIdea(ideas);
  return (
    <>
      <IdeaHeader
        {...sections.rows}
        onMove={(status) => moveIdea(idea.id, { status, beforeId: null })}
      />
      <DownloadBar />
      <IdeaSections key={idea.status} {...sections} />
    </>
  );
};

/** Radix focuses the first button, so the title pencil would open with a focus ring and a tooltip. */
const focusDialogItself = (event: Event): void => {
  event.preventDefault();
  if (event.currentTarget instanceof HTMLElement) event.currentTarget.focus();
};

/** The address holds the open idea, so a reload or a shared link opens it again. */
export const IdeaDialog = ({ ideaId }: { readonly ideaId: IdeaId }) => {
  const ideas = useAllRows("idea");
  const idea = ideas.find(({ id }) => id === ideaId);
  return (
    <Dialog open onOpenChange={(isOpen) => !isOpen && navigate(boardPath)}>
      <DialogContent
        className="top-0 flex h-[calc(100dvh-var(--notice-space))] max-h-none w-full max-w-full translate-y-0 flex-col gap-0 overflow-hidden rounded-none p-0 sm:top-6 sm:h-[calc(100dvh-3rem-max(0px,var(--notice-space)-1.5rem))] sm:max-w-5xl sm:rounded-lg"
        onOpenAutoFocus={focusDialogItself}
      >
        {idea ? (
          <IdeaDetail key={idea.id} idea={idea} ideas={ideas} />
        ) : (
          <div className="flex flex-1 items-center justify-center">
            <DialogTitle className="sr-only">Idėja nerasta</DialogTitle>
            <DialogDescription className="sr-only">Šios idėjos nėra lentoje</DialogDescription>
            <EmptyState
              icon={SearchXIcon}
              title="Šios idėjos čia nėra. Ji gali būti šiukšlinėje arba dar sinchronizuojama."
            />
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
};
