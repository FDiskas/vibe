import { useDraggable, useDroppable } from "@dnd-kit/core";
import {
  CircleAlertIcon,
  CircleHelpIcon,
  ListChecksIcon,
  TriangleAlertIcon,
  type LucideIcon,
} from "lucide-react";
import { useMemo } from "react";
import { cn } from "cn";
import { Link } from "@/app/link";
import { ideaPath } from "@/app/router";
import { Badge } from "@/components/ui/badge";
import { Card, CardTitle } from "@/components/ui/card";
import type { Idea } from "@/db/rows";
import { AttachmentImage } from "@/features/attachments/attachment-gallery";
import { toPlainText } from "@/lib/text";
import { needsVerification, type IdeaStatus } from "@/shared/statuses";
import type { CardSummary } from "./card-summary";
import { IdeaJobBadge } from "./idea-job-badge";
import { IdeaMenu } from "./idea-menu";

const CountBadge = ({
  icon: Icon,
  count,
  label,
}: {
  icon: LucideIcon;
  count: number;
  label: string;
}) =>
  count > 0 && (
    <Badge variant="secondary">
      <Icon aria-hidden />
      {label}: {count}
    </Badge>
  );

interface IdeaCardContentProps {
  readonly idea: Idea;
  readonly summary: CardSummary;
}

export const IdeaCardContent = ({ idea, summary }: IdeaCardContentProps) => {
  const excerpt = useMemo(() => toPlainText(idea.descriptionMarkdown), [idea.descriptionMarkdown]);
  const { openQuestions, openConflicts, waitingItems, thumbnail, unfinishedJobs, stoppedJobs } =
    summary;
  return (
    <>
      {thumbnail && (
        <AttachmentImage attachment={thumbnail} className="h-28 w-full rounded-t-xl object-cover" />
      )}
      <div className="grid gap-2 p-3">
        <CardTitle className="-ml-1 line-clamp-2 min-h-8 pr-9 pl-1 text-sm leading-snug font-medium break-words">
          <Link
            href={ideaPath(idea.id)}
            draggable={false}
            className="rounded-sm outline-none after:absolute after:inset-0 after:rounded-xl focus-visible:after:ring-[3px] focus-visible:after:ring-ring"
          >
            {idea.title}
          </Link>
        </CardTitle>
        {excerpt && (
          <p className="-mx-1 line-clamp-2 px-1 text-sm break-words text-muted-foreground">
            {excerpt}
          </p>
        )}
        <div className="flex flex-wrap gap-1.5 empty:hidden">
          <IdeaJobBadge jobs={unfinishedJobs} />
          <CountBadge icon={CircleAlertIcon} count={stoppedJobs} label="Sustojo DI darbai" />
          <CountBadge icon={CircleHelpIcon} count={openQuestions} label="Atviri klausimai" />
          <CountBadge icon={TriangleAlertIcon} count={openConflicts} label="Prieštaravimai" />
          {needsVerification(idea.status) && (
            <CountBadge icon={ListChecksIcon} count={waitingItems} label="Laukia patikros" />
          )}
          {summary.hasCost && (
            <span className="self-center text-xs text-muted-foreground tabular-nums">
              DI · {summary.cost}
            </span>
          )}
        </div>
      </div>
    </>
  );
};

interface IdeaCardProps extends IdeaCardContentProps {
  readonly onMove: (status: IdeaStatus) => void;
  readonly onDelete: () => void;
}

export const IdeaCard = ({ idea, summary, onMove, onDelete }: IdeaCardProps) => {
  const drag = useDraggable({ id: idea.id });
  const drop = useDroppable({
    id: `card:${idea.id}`,
    data: { status: idea.status, beforeId: idea.id },
  });
  return (
    <li ref={drop.setNodeRef}>
      <Card
        ref={drag.setNodeRef}
        {...drag.listeners}
        className={cn(
          "relative gap-0 py-0 shadow-none transition-shadow select-none hover:shadow-md",
          drag.isDragging && "opacity-40",
          drop.isOver && !drag.isDragging && "ring-2 ring-primary",
        )}
      >
        <IdeaCardContent idea={idea} summary={summary} />
        <div
          role="presentation"
          className={cn("absolute right-0 z-10", summary.thumbnail ? "top-28" : "top-0")}
          onMouseDown={(event) => event.stopPropagation()}
          onTouchStart={(event) => event.stopPropagation()}
        >
          <IdeaMenu idea={idea} onMove={onMove} onDelete={onDelete} />
        </div>
      </Card>
    </li>
  );
};
