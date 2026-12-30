import { Suspense, useEffect, useState, type ReactNode } from "react";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import type { Idea } from "@/db/rows";
import { announce } from "@/features/automation/events";
import { useIdeaActions } from "@/features/board/use-idea-actions";
import { pendingProposal } from "@/features/proposals/proposal-store";
import { StepView } from "@/features/wizard/step-view";
import { useWizardState, WizardContext } from "@/features/wizard/use-wizard";
import { WizardProgress } from "@/features/wizard/wizard-progress";
import type { WizardStep } from "@/features/wizard/wizard-step";
import { DiscussionTab } from "./discussion-tab";
import { IdeaHeader } from "./idea-header";
import { useIdeaScreenRows } from "./use-idea-rows";
import { WholeIdea } from "./whole-idea";

type IdeaTab = "step" | "whole" | "discussion";

const TAB_CONTENT = "mt-0 flex min-h-0 flex-1 flex-col";

/** Hidden labels are absolute, so without "relative" they would stretch the window itself. */
const Page = ({ children }: { readonly children: ReactNode }) => (
  <div
    data-idea-content
    className="relative min-h-0 min-w-0 flex-1 overflow-x-hidden overflow-y-auto px-4 pt-4 pb-8 sm:px-6"
  >
    {children}
  </div>
);

interface IdeaScreenProps {
  readonly idea: Idea;
  readonly ideas: ReadonlyArray<Idea>;
}

/** The next step stands in front. The whole idea and the discussion are one press away. */
export const IdeaScreen = ({ idea, ideas }: IdeaScreenProps) => {
  const rows = useIdeaScreenRows(idea);
  const actions = useIdeaActions(ideas);
  const [tab, setTab] = useState<IdeaTab>("step");
  const wizard = useWizardState(rows, { actions, openDiscussion: () => setTab("discussion") });
  const openStep = (step: WizardStep): void => {
    wizard.goTo(step);
    setTab("step");
  };
  const { id } = idea;
  useEffect(() => announce({ event: "idea-opened", ideaId: id }), [id]);
  const hasSuggestedText = pendingProposal(rows.proposals, "description") !== null;

  return (
    <WizardContext value={wizard}>
      <IdeaHeader idea={idea} actions={actions} />
      <Tabs
        value={tab}
        onValueChange={(value) => setTab(value as IdeaTab)}
        className="min-h-0 flex-1 gap-0"
      >
        <TabsList className="mx-4 mt-2 sm:mx-6 keyboard-open:hidden">
          <TabsTrigger value="step">Žingsnis</TabsTrigger>
          <TabsTrigger value="whole">Visa idėja</TabsTrigger>
          <TabsTrigger value="discussion">
            Aptarimas
            {hasSuggestedText && <Badge aria-label="Yra siūlomas aprašymas">1</Badge>}
          </TabsTrigger>
        </TabsList>
        {/* A part that still loads its rows must not hide the whole dialog. */}
        <Suspense fallback={<Skeleton className="m-4 h-24" />}>
          <TabsContent value="step" className={TAB_CONTENT}>
            <WizardProgress />
            <StepView />
          </TabsContent>
          <TabsContent value="whole" className={TAB_CONTENT}>
            <Page>
              <WholeIdea onOpenStep={openStep} />
            </Page>
          </TabsContent>
          <TabsContent value="discussion" className={TAB_CONTENT}>
            <Page>
              <DiscussionTab onChoose={() => setTab("step")} />
            </Page>
          </TabsContent>
        </Suspense>
      </Tabs>
    </WizardContext>
  );
};
