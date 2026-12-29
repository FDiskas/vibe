import { ArrowRightIcon, CheckIcon, PencilIcon, XIcon } from "lucide-react";
import { useState } from "react";
import { ActionButton } from "@/components/action-button";
import { IconButton } from "@/components/icon-button";
import { Button } from "@/components/ui/button";
import { DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useEvolu } from "@/db/evolu";
import type { Idea } from "@/db/rows";
import { updateIdea } from "@/features/board/idea-store";
import { IDEA_STATUS_ICONS } from "@/features/board/status-icons";
import { ExportDialog, type ExportDialogProps } from "@/features/export/export-dialog";
import { useDraft } from "@/lib/use-draft";
import { IDEA_STATUS_LABELS, IDEA_STATUSES, type IdeaStatus } from "@/shared/statuses";

/** The usual next step, offered as one button. The user can still pick any status. */
const NEXT_STATUS: Partial<Record<IdeaStatus, IdeaStatus>> = {
  idea: "questions",
  ready: "implementing",
  analyzing: "implementing",
  implementing: "done",
};
const EXPORTABLE = new Set<IdeaStatus>(["ready", "analyzing", "implementing", "done"]);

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
      className="flex flex-wrap items-center gap-1"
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
        aria-label="Įrašyti pavadinimą"
        disabledReason={isEmpty ? "Įrašykite pavadinimą" : null}
      >
        <CheckIcon />
      </ActionButton>
      <IconButton label="Atšaukti" icon={<XIcon />} onClick={close} />
    </form>
  );
};

interface IdeaHeaderProps extends ExportDialogProps {
  readonly onMove: (status: IdeaStatus) => void;
}

export const IdeaHeader = ({ onMove, ...exportProps }: IdeaHeaderProps) => {
  const { idea } = exportProps;
  const [isEditing, setIsEditing] = useState(false);
  const next = NEXT_STATUS[idea.status];
  return (
    <DialogHeader className="gap-2 border-b p-4 text-left sm:px-6 md:flex-row md:items-start md:justify-between md:gap-4 md:pr-14">
      <div className="flex min-w-0 flex-1 items-start gap-1 max-md:pr-10">
        <DialogTitle
          className={isEditing ? "sr-only" : "min-w-0 py-2 text-lg leading-snug break-words"}
        >
          {idea.title}
        </DialogTitle>
        {isEditing ? (
          <div className="flex-1">
            <TitleEditor idea={idea} onClose={() => setIsEditing(false)} />
          </div>
        ) : (
          <IconButton
            label="Keisti pavadinimą"
            icon={<PencilIcon />}
            onClick={() => setIsEditing(true)}
          />
        )}
      </div>
      <DialogDescription className="sr-only">
        Idėjos būsena: {IDEA_STATUS_LABELS[idea.status]}
      </DialogDescription>
      <div className="flex shrink-0 flex-wrap gap-2 keyboard-open:hidden">
        {EXPORTABLE.has(idea.status) && <ExportDialog {...exportProps} />}
        {next && (
          <Button variant="outline" onClick={() => onMove(next)}>
            <ArrowRightIcon />Į „{IDEA_STATUS_LABELS[next]}“
          </Button>
        )}
        <Select value={idea.status} onValueChange={(status) => onMove(status as IdeaStatus)}>
          <SelectTrigger aria-label="Būsena">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {IDEA_STATUSES.map((status) => {
              const Icon = IDEA_STATUS_ICONS[status];
              return (
                <SelectItem key={status} value={status}>
                  <Icon />
                  {IDEA_STATUS_LABELS[status]}
                </SelectItem>
              );
            })}
          </SelectContent>
        </Select>
      </div>
    </DialogHeader>
  );
};
