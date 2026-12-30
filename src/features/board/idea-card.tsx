import { useDraggable, useDroppable } from "@dnd-kit/core";
import { useMemo, type SyntheticEvent } from "react";
import { cn } from "cn";
import { Link } from "@/app/link";
import { ideaPath } from "@/app/router";
import { UnlinkedMarkdown } from "@/components/markdown/inline-markdown";
import { toPlainText } from "@/components/markdown/plain-text";
import { Card, CardTitle } from "@/components/ui/card";
import type { Idea } from "@/db/rows";
import { AttachmentImage } from "@/features/attachments/attachment-image";
import type { CardSummary } from "./card-summary";
import { CostBadge, ImplementingBadge } from "./idea-badges";
import { IdeaMenu } from "./idea-menu";
import { CardProgress, NextStepMark } from "./next-step-mark";
import type { IdeaActions } from "./use-idea-actions";

/** A press on a control of the card must not start a drag. */
const keepFromDrag = {
  onMouseDown: (event: SyntheticEvent) => event.stopPropagation(),
  onTouchStart: (event: SyntheticEvent) => event.stopPropagation(),
};

interface IdeaCardContentProps {
  readonly idea: Idea;
  readonly summary: CardSummary;
}

export const IdeaCardContent = ({ idea, summary }: IdeaCardContentProps) => {
  const excerpt = useMemo(() => toPlainText(idea.descriptionMarkdown), [idea.descriptionMarkdown]);
  const { thumbnail, next, stage, marks, cost } = summary;
  return (
    <>
      {thumbnail && (
        <AttachmentImage attachment={thumbnail} className="h-28 w-full rounded-t-xl object-cover" />
      )}
      <div className="grid min-w-0 p-3">
        <CardTitle className="-ml-1 line-clamp-2 min-h-8 pr-9 pl-1 text-sm leading-snug font-medium break-words">
          <Link
            href={ideaPath(idea.id)}
            draggable={false}
            className="rounded-sm outline-none after:absolute after:inset-0 after:rounded-xl focus-visible:after:ring-[3px] focus-visible:after:ring-ring"
          >
            <UnlinkedMarkdown markdown={idea.title} />
          </Link>
        </CardTitle>
        {excerpt && (
          <p className="-mx-1 line-clamp-2 px-1 text-sm break-words text-muted-foreground">
            {excerpt}
          </p>
        )}
        <NextStepMark next={next} />
        <CardProgress stage={stage} marks={marks} />
        <div
          role="presentation"
          className="relative z-10 -mb-2 flex w-fit max-w-full flex-wrap items-center gap-x-1.5 empty:hidden"
          {...keepFromDrag}
        >
          <ImplementingBadge idea={idea} />
          {cost && <CostBadge cost={cost} />}
        </div>
      </div>
    </>
  );
};

interface IdeaCardProps extends IdeaCardContentProps {
  readonly actions: IdeaActions;
}

/** The menu lies above the stretched link of the title. */
export const CardMenu = ({ idea, summary, actions }: IdeaCardProps) => (
  <div
    role="presentation"
    className={cn("absolute right-0 z-10", summary.thumbnail ? "top-28" : "top-0")}
    {...keepFromDrag}
  >
    <IdeaMenu idea={idea} actions={actions} />
  </div>
);

export const IdeaCard = ({ idea, summary, actions }: IdeaCardProps) => {
  const drag = useDraggable({ id: idea.id });
  const drop = useDroppable({
    id: `card:${idea.id}`,
    data: { status: idea.status, beforeId: idea.id },
  });
  return (
    <li ref={drop.setNodeRef} className="min-w-0">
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
        <CardMenu idea={idea} summary={summary} actions={actions} />
      </Card>
    </li>
  );
};
