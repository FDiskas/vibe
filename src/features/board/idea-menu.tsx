import {
  ArchiveIcon,
  ArchiveRestoreIcon,
  EllipsisVerticalIcon,
  HammerIcon,
  Trash2Icon,
} from "lucide-react";
import type { ReactElement } from "react";
import { toPlainText } from "@/components/markdown/plain-text";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { hasImplementationMark } from "@/db/idea-status";
import type { Idea } from "@/db/rows";
import { IDEA_STATUS_LABELS, IDEA_STATUSES } from "@/shared/statuses";
import { IDEA_STATUS_ICONS } from "./status-icons";
import type { IdeaActions } from "./use-idea-actions";

interface IdeaMenuProps {
  readonly idea: Idea;
  readonly actions: IdeaActions;
}

const StatusItems = ({ idea, actions }: IdeaMenuProps) => {
  return (
    <>
      <DropdownMenuLabel>Būsena</DropdownMenuLabel>
      {IDEA_STATUSES.map((status) => {
        const Icon = IDEA_STATUS_ICONS[status];
        const isCurrent = status === idea.status;
        return (
          <DropdownMenuItem
            key={status}
            disabled={isCurrent}
            onSelect={() => void actions.move(idea.id, { status, beforeId: null })}
          >
            <Icon />
            {IDEA_STATUS_LABELS[status]}
            {isCurrent && <span className="ml-auto text-xs">dabar čia</span>}
          </DropdownMenuItem>
        );
      })}
      <DropdownMenuSeparator />
      {idea.status === "ready" && (
        <DropdownMenuCheckboxItem
          checked={hasImplementationMark(idea)}
          onCheckedChange={(isChecked) => actions.markImplementing(idea, isChecked)}
        >
          <HammerIcon />
          Įgyvendinama
        </DropdownMenuCheckboxItem>
      )}
      <DropdownMenuItem onSelect={() => actions.archive(idea)}>
        <ArchiveIcon />Į archyvą
      </DropdownMenuItem>
    </>
  );
};

/** The status menu of an idea, the same on a card, in the archive and on the idea screen. */
export const IdeaStatusMenu = ({
  idea,
  actions,
  trigger,
}: IdeaMenuProps & { readonly trigger: ReactElement }) => (
  <DropdownMenu>
    <DropdownMenuTrigger asChild>{trigger}</DropdownMenuTrigger>
    <DropdownMenuContent align="end" className="min-w-52">
      {idea.isArchived ? (
        <DropdownMenuItem onSelect={() => void actions.restore(idea)}>
          <ArchiveRestoreIcon />
          Grąžinti iš archyvo
        </DropdownMenuItem>
      ) : (
        <StatusItems idea={idea} actions={actions} />
      )}
      <DropdownMenuItem variant="destructive" onSelect={() => actions.moveToTrash(idea.id)}>
        <Trash2Icon />Į šiukšlinę
      </DropdownMenuItem>
    </DropdownMenuContent>
  </DropdownMenu>
);

export const IdeaMenu = ({ idea, actions }: IdeaMenuProps) => (
  <IdeaStatusMenu
    idea={idea}
    actions={actions}
    trigger={
      <Button
        variant="ghost"
        size="icon"
        aria-label={`Idėjos „${toPlainText(idea.title)}“ veiksmai`}
      >
        <EllipsisVerticalIcon />
      </Button>
    }
  />
);
