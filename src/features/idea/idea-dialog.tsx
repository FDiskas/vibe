import { IdeaCosts } from "@/features/costs/cost-view";
import { InternalTools } from "@/features/routing/internal-tools";
import {
  BookOpenIcon,
  CircleHelpIcon,
  ClipboardCheckIcon,
  FileTextIcon,
  HammerIcon,
  ListChecksIcon,
  MessagesSquareIcon,
  MicroscopeIcon,
  ScrollTextIcon,
  SearchXIcon,
  CpuIcon,
  TriangleAlertIcon,
  type LucideIcon,
} from "lucide-react";
import { Suspense, useState, type ReactNode } from "react";
import { boardPath, navigate } from "@/app/router";
import { EmptyState } from "@/components/empty-state";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { Skeleton } from "@/components/ui/skeleton";
import { useAllRows, useIdeaRows } from "@/db/queries";
import type { Idea } from "@/db/rows";
import type { IdeaId } from "@/db/schema";
import { AnalysisSection } from "@/features/analysis/analysis-section";
import { useMoveIdea } from "@/features/board/use-idea-actions";
import { ConflictsSection } from "@/features/consistency/conflicts-section";
import { GlossarySection } from "@/features/glossary/glossary-section";
import { AutomaticJobs } from "@/features/jobs/automatic-jobs";
import { JobLogList } from "@/features/jobs/job-log-list";
import { PreciseSection } from "@/features/proposals/precise-section";
import { QuestionsSection } from "@/features/questions/questions-section";
import { VerificationSection } from "@/features/verification/verification-section";
import { needsVerification } from "@/shared/statuses";
import { DescriptionSection } from "./description-section";
import { DiscussionSection } from "./discussion-section";
import { IdeaHeader } from "./idea-header";
import { openSections, orderSections, type IdeaSection } from "./idea-sections";
import { ImplementationSection } from "./implementation-section";

interface SectionView {
  readonly title: string;
  readonly icon: LucideIcon;
  /** What waits for the user in the section, in words. */
  readonly badge?: string | null;
  readonly content: ReactNode;
}

const badgeOf = (label: string, count: number): string | null =>
  count > 0 ? `${label}: ${count}` : null;

const useSections = (idea: Idea) => {
  const questions = useIdeaRows("question", idea.id);
  const glossary = useIdeaRows("glossaryTerm", idea.id);
  const conflicts = useIdeaRows("conflict", idea.id);
  const items = useIdeaRows("verificationItem", idea.id);
  const attachments = useIdeaRows("attachment", idea.id);
  const proposals = useIdeaRows("proposal", idea.id);
  const jobs = useIdeaRows("jobLog", idea.id);
  const rows = { idea, questions, glossary, conflicts, attachments, proposals, jobs };
  const openConflicts = conflicts.filter(({ status }) => status === "open").length;

  const views: Record<IdeaSection, SectionView> = {
    conflicts: {
      title: "Prieštaravimai",
      icon: TriangleAlertIcon,
      badge: badgeOf("Atviri", openConflicts),
      content: <ConflictsSection {...rows} />,
    },
    description: {
      title: "Aprašymas",
      icon: FileTextIcon,
      content: <DescriptionSection idea={idea} attachments={attachments} />,
    },
    discussion: {
      title: "Aptarimas",
      icon: MessagesSquareIcon,
      content: <DiscussionSection {...rows} />,
    },
    questions: {
      title: "Klausimai",
      icon: CircleHelpIcon,
      badge: badgeOf("Atviri", questions.filter(({ status }) => status === "open").length),
      content: <QuestionsSection {...rows} />,
    },
    precise: {
      title: "Tikslus aprašymas",
      icon: ClipboardCheckIcon,
      content: <PreciseSection {...rows} />,
    },
    glossary: {
      title: "Žodynas",
      icon: BookOpenIcon,
      badge: badgeOf("Iš viso", glossary.length),
      content: <GlossarySection ideaId={idea.id} glossary={glossary} />,
    },
    analysis: {
      title: "Analizė",
      icon: MicroscopeIcon,
      content: <AnalysisSection {...rows} />,
    },
    implementation: {
      title: "Įgyvendinimas",
      icon: HammerIcon,
      content: <ImplementationSection idea={idea} />,
    },
    verification: {
      title: "Patikra",
      icon: ListChecksIcon,
      badge: needsVerification(idea.status)
        ? badgeOf("Laukia", items.filter(({ status }) => status === "waiting").length)
        : null,
      content: <VerificationSection {...rows} items={items} />,
    },
    tools: { title: "Vidinis DI kontekstas", icon: CpuIcon, content: <InternalTools {...rows} /> },
    logs: {
      title: "Fono darbų logai",
      icon: ScrollTextIcon,
      content: <JobLogList jobs={jobs} />,
    },
  };
  return { rows, views, hasConflicts: openConflicts > 0 };
};

type Sections = ReturnType<typeof useSections>;

const SectionList = ({
  idea,
  views,
  hasConflicts,
}: Omit<Sections, "rows"> & { readonly idea: Idea }) => {
  // The order stays put while the user works. Only a new status arranges the sections again.
  const [order] = useState(() => orderSections(idea.status, hasConflicts));
  const [opened, setOpened] = useState<string[]>(() => openSections(idea.status, hasConflicts));
  return (
    <Accordion
      type="multiple"
      value={opened}
      onValueChange={setOpened}
      className="px-4 pb-8 sm:px-6"
    >
      {order.map((section) => {
        const { title, icon: Icon, badge, content } = views[section];
        return (
          <AccordionItem key={section} value={section}>
            <AccordionTrigger>
              <span className="flex items-center gap-2">
                <Icon className="size-4 text-muted-foreground" aria-hidden />
                {title}
                {badge && <Badge variant="secondary">{badge}</Badge>}
              </span>
            </AccordionTrigger>
            <AccordionContent className="min-w-0">
              {/* A section that still loads its rows must not hide the whole dialog. */}
              <Suspense fallback={<Skeleton className="h-24 w-full" />}>{content}</Suspense>
            </AccordionContent>
          </AccordionItem>
        );
      })}
    </Accordion>
  );
};

const IdeaDetail = ({
  idea,
  ideas,
}: {
  readonly idea: Idea;
  readonly ideas: ReadonlyArray<Idea>;
}) => {
  const { rows, views, hasConflicts } = useSections(idea);
  const moveIdea = useMoveIdea(ideas);
  return (
    <>
      <IdeaHeader {...rows} onMove={(status) => moveIdea(idea.id, { status, beforeId: null })} />
      <div className="min-h-0 min-w-0 flex-1 overflow-x-hidden overflow-y-auto">
        <AutomaticJobs jobs={rows.jobs} />
        <IdeaCosts jobs={rows.jobs} questions={rows.questions} />
        <SectionList key={idea.status} idea={idea} views={views} hasConflicts={hasConflicts} />
      </div>
    </>
  );
};

/** The address holds the open idea, so a reload or a shared link opens it again. */
export const IdeaDialog = ({ ideaId }: { readonly ideaId: IdeaId }) => {
  const ideas = useAllRows("idea");
  const idea = ideas.find(({ id }) => id === ideaId);
  return (
    <Dialog open onOpenChange={(isOpen) => !isOpen && navigate(boardPath)}>
      <DialogContent className="top-0 flex h-[calc(100dvh-var(--notice-space))] max-h-none w-full max-w-full translate-y-0 flex-col gap-0 overflow-hidden rounded-none p-0 sm:top-6 sm:h-[calc(100dvh-3rem-max(0px,var(--notice-space)-1.5rem))] sm:max-w-4xl sm:rounded-lg">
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
