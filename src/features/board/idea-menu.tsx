import { EllipsisVerticalIcon, Trash2Icon } from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Button } from "@/components/ui/button";
import type { Idea } from "@/db/rows";
import { IDEA_STATUS_LABELS, IDEA_STATUSES, type IdeaStatus } from "@/shared/statuses";
import { IDEA_STATUS_ICONS } from "./status-icons";

interface IdeaMenuProps {
  readonly idea: Idea;
  readonly onMove: (status: IdeaStatus) => void;
  readonly onDelete: () => void;
}

export const IdeaMenu = ({ idea, onMove, onDelete }: IdeaMenuProps) => (
  <DropdownMenu>
    <DropdownMenuTrigger asChild>
      <Button variant="ghost" size="icon" aria-label={`Idėjos „${idea.title}“ veiksmai`}>
        <EllipsisVerticalIcon />
      </Button>
    </DropdownMenuTrigger>
    <DropdownMenuContent align="end" className="min-w-52">
      <DropdownMenuLabel>Perkelti į</DropdownMenuLabel>
      {IDEA_STATUSES.map((status) => {
        const Icon = IDEA_STATUS_ICONS[status];
        return (
          <DropdownMenuItem
            key={status}
            disabled={status === idea.status}
            onSelect={() => onMove(status)}
          >
            <Icon />
            {IDEA_STATUS_LABELS[status]}
            {status === idea.status && <span className="ml-auto text-xs">dabar čia</span>}
          </DropdownMenuItem>
        );
      })}
      <DropdownMenuSeparator />
      <DropdownMenuItem variant="destructive" onSelect={onDelete}>
        <Trash2Icon />Į šiukšlinę
      </DropdownMenuItem>
    </DropdownMenuContent>
  </DropdownMenu>
);
