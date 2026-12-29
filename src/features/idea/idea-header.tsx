import { ArchiveIcon, CheckIcon, ChevronDownIcon, PencilIcon, XIcon } from "lucide-react";
import { useState } from "react";
import { ActionButton } from "@/components/action-button";
import { IconButton } from "@/components/icon-button";
import { Button } from "@/components/ui/button";
import { DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { useEvolu } from "@/db/evolu";
import type { Idea, JobLog } from "@/db/rows";
import { CostBadge, ImplementingBadge } from "@/features/board/idea-badges";
import { IdeaStatusMenu } from "@/features/board/idea-menu";
import { updateIdea } from "@/features/board/idea-store";
import { IDEA_STATUS_ICONS } from "@/features/board/status-icons";
import type { IdeaActions } from "@/features/board/use-idea-actions";
import { ConflictMark, type OpenConflicts } from "@/features/consistency/conflict-mark";
import { costOfJobs, formatShortCost } from "@/features/costs/ledger";
import { useExchangeRate } from "@/features/costs/use-exchange-rate";
import { plural } from "@/lib/plural";
import { useDraft } from "@/lib/use-draft";
import { IDEA_STATUS_LABELS } from "@/shared/statuses";

const CONFLICTS = { one: "prieštaravimas", few: "prieštaravimai", other: "prieštaravimų" };

const TitleEditor = ({ idea, onClose }: { readonly idea: Idea; readonly onClose: () => void }) => {
  const db = useEvolu();
  const draft = useDraft(`title.${idea.id}`, idea.title);
  const isEmpty = draft.text.trim() === "";
  const close = (): void => {
    draft.clear();
    onClose();
  };
  return (
    <form
      className="flex flex-1 flex-wrap items-center gap-1"
      onSubmit={(event) => {
        event.preventDefault();
        updateIdea(db, idea.id, { title: draft.text.trim() });
        close();
      }}
    >
      <Input
        autoFocus
        aria-label="Pavadinimas"
        className="min-w-40 flex-1"
        value={draft.text}
        onChange={(event) => draft.setText(event.target.value)}
      />
      <ActionButton
        type="submit"
        size="icon"
        variant="outline"
        aria-label="Įrašyti pavadinimą"
        disabledReason={isEmpty ? "Įrašykite pavadinimą" : null}
      >
        <CheckIcon />
      </ActionButton>
      <IconButton label="Atšaukti" icon={<XIcon />} onClick={close} />
    </form>
  );
};

const StatusButton = ({
  idea,
  actions,
}: {
  readonly idea: Idea;
  readonly actions: IdeaActions;
}) => {
  const Icon = idea.isArchived ? ArchiveIcon : IDEA_STATUS_ICONS[idea.status];
  const label = idea.isArchived ? "Archyve" : IDEA_STATUS_LABELS[idea.status];
  return (
    <IdeaStatusMenu
      idea={idea}
      actions={actions}
      trigger={
        <Button variant="outline" aria-label={`Būsena: ${label}`}>
          <Icon className="text-muted-foreground" />
          {label}
          <ChevronDownIcon className="text-muted-foreground" />
        </Button>
      }
    />
  );
};

interface IdeaHeaderProps {
  readonly idea: Idea;
  readonly jobs: ReadonlyArray<JobLog>;
  readonly actions: IdeaActions;
  readonly conflictCount: number;
  readonly onOpenConflicts: OpenConflicts;
}

export const IdeaHeader = ({
  idea,
  jobs,
  actions,
  conflictCount,
  onOpenConflicts,
}: IdeaHeaderProps) => {
  const [isEditing, setIsEditing] = useState(false);
  const cost = costOfJobs(jobs, useExchangeRate().eurPerUsd);
  return (
    <DialogHeader className="gap-1 border-b px-4 pt-3 pb-2 text-left sm:px-6">
      <div className="flex min-w-0 items-start gap-1 pr-10">
        <DialogTitle
          className={isEditing ? "sr-only" : "min-w-0 py-2 text-lg leading-snug break-words"}
        >
          {idea.title}
        </DialogTitle>
        {isEditing ? (
          <TitleEditor idea={idea} onClose={() => setIsEditing(false)} />
        ) : (
          <IconButton
            label="Keisti pavadinimą"
            icon={<PencilIcon />}
            onClick={() => setIsEditing(true)}
          />
        )}
      </div>
      <DialogDescription className="sr-only">Idėjos aprašymas ir sprendimai</DialogDescription>
      <div className="flex flex-wrap items-center gap-x-2 keyboard-open:hidden">
        <StatusButton idea={idea} actions={actions} />
        {conflictCount > 0 && (
          <ConflictMark label={plural(conflictCount, CONFLICTS)} onOpen={onOpenConflicts} />
        )}
        <ImplementingBadge idea={idea} />
        {(cost.known > 0 || cost.unknown > 0) && (
          <CostBadge cost={formatShortCost(cost)} hasUnknownCost={cost.unknown > 0} />
        )}
      </div>
    </DialogHeader>
  );
};
