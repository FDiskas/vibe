import { Suspense, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { Skeleton } from "@/components/ui/skeleton";
import type { Idea } from "@/db/rows";
import { useIdeaActions } from "@/features/board/use-idea-actions";
import { ConflictsDialog } from "@/features/consistency/conflicts-dialog";
import { openConflicts } from "@/features/consistency/open-conflicts";
import { ExportDialog } from "@/features/export/export-dialog";
import { CURRENT_QUESTION_ID } from "@/features/questions/current-question";
import { ManualQuestionDialog } from "@/features/questions/manual-question-dialog";
import { useOpenedDialog } from "@/lib/use-opened-dialog";
import { foldTriggerId, type FoldName } from "./fold-section";
import { IdeaFolds, type FoldChoices } from "./idea-folds";
import { IdeaHeader } from "./idea-header";
import { IdeaMain } from "./idea-main";
import { JobLines } from "./job-lines";
import { MoreActions } from "./more-actions";
import { primaryActionOf } from "./primary-action";
import { PrimaryButton } from "./primary-button";
import { useIdeaScreenRows } from "./use-idea-rows";

/** Puts the cursor where the answer goes, also when the user closed the question. */
const focusAnswer = (): void => {
  const card = document.getElementById(CURRENT_QUESTION_ID);
  const trigger = card?.querySelector<HTMLElement>("button[aria-expanded]");
  if (trigger?.ariaExpanded === "false") flushSync(() => trigger.click());
  const editor = card?.querySelector<HTMLElement>("[role=textbox]");
  editor?.focus();
  editor?.scrollIntoView({ block: "center" });
};

const primaryElement = (): HTMLElement | null =>
  document.querySelector<HTMLElement>("[data-primary-action]");

interface IdeaScreenProps {
  readonly idea: Idea;
  readonly ideas: ReadonlyArray<Idea>;
}

/** The whole default view: the text, the current step, the decisions and one main button. */
export const IdeaScreen = ({ idea, ideas }: IdeaScreenProps) => {
  const rows = useIdeaScreenRows(idea);
  const { questions, conflicts, jobs } = rows;
  const actions = useIdeaActions(ideas);
  const [foldChoices, setFoldChoices] = useState<FoldChoices>({});
  const moreButton = useRef<HTMLButtonElement>(null);
  const exportDialog = useOpenedDialog();
  const questionDialog = useOpenedDialog();
  const conflictsDialog = useOpenedDialog();
  const open = openConflicts(conflicts, questions);
  const primary = primaryActionOf(rows);

  const chooseFold = (name: FoldName, isOpen: boolean | undefined): void =>
    setFoldChoices((choices) => ({ ...choices, [name]: isOpen }));
  const revealFold = (name: FoldName): void => {
    flushSync(() => chooseFold(name, true));
    const trigger = document.getElementById(foldTriggerId(name));
    trigger?.focus({ preventScroll: true });
    trigger?.scrollIntoView({ block: "start" });
  };

  return (
    <>
      <IdeaHeader
        idea={idea}
        jobs={jobs}
        actions={actions}
        conflictCount={open.length}
        onOpenConflicts={conflictsDialog.open}
      />
      <div
        data-idea-content
        className="min-h-0 min-w-0 flex-1 overflow-x-hidden overflow-y-auto px-4 pt-3 pb-8 sm:px-6"
      >
        {/* A part that still loads its rows must not hide the whole dialog. */}
        <Suspense fallback={<Skeleton className="h-24 w-full" />}>
          <IdeaMain rows={rows} openConflicts={open} onOpenConflicts={conflictsDialog.open} />
          <IdeaFolds rows={rows} choices={foldChoices} onChoose={chooseFold} />
        </Suspense>
      </div>
      <footer className="border-t bg-background pb-[env(safe-area-inset-bottom)] keyboard-open:hidden">
        <JobLines jobs={jobs} />
        <div className="flex flex-wrap items-start justify-between gap-2 px-4 py-3 sm:px-6">
          <PrimaryButton
            action={primary}
            ideaId={idea.id}
            jobs={jobs}
            onPrepare={() => void actions.move(idea.id, { status: "ready", beforeId: null })}
            onDirect={{
              restore: () => void actions.restore(idea),
              answer: focusAnswer,
              export: () => exportDialog.open(primaryElement()),
              verify: () => revealFold("verification"),
            }}
          />
          <MoreActions
            rows={rows}
            primary={primary}
            triggerRef={moreButton}
            onExport={() => exportDialog.open(moreButton.current)}
            onAddQuestion={() => questionDialog.open(moreButton.current)}
          />
        </div>
      </footer>
      <ExportDialog {...rows} {...exportDialog.props} />
      <ManualQuestionDialog ideaId={idea.id} {...questionDialog.props} />
      <ConflictsDialog {...rows} {...conflictsDialog.props} />
    </>
  );
};
