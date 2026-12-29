import {
  closestCorners,
  DndContext,
  DragOverlay,
  MouseSensor,
  pointerWithin,
  TouchSensor,
  useSensor,
  useSensors,
  type CollisionDetection,
  type DragEndEvent,
} from "@dnd-kit/core";
import { useMemo, useState } from "react";
import { cn } from "cn";
import { ArchiveIcon } from "lucide-react";
import { Link } from "@/app/link";
import { archivePath } from "@/app/router";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { useAllRows } from "@/db/queries";
import type { Idea } from "@/db/rows";
import type { IdeaId } from "@/db/schema";
import { comparePositions } from "@/db/values";
import { FirstRun } from "@/features/onboarding/first-run";
import { IDEA_STATUSES, type IdeaStatus } from "@/shared/statuses";
import { BoardColumn } from "./board-column";
import { ColumnIndicator, useColumnPager } from "./column-pager";
import { IdeaCard, IdeaCardContent } from "./idea-card";
import type { BoardTarget } from "./idea-store";
import { NewIdeaDialog } from "./new-idea-dialog";
import { StatusNotice } from "./status-notice";
import { useCardSummaries } from "./use-card-summaries";
import { useIdeaActions } from "./use-idea-actions";

const MOUSE_DRAG_DISTANCE_PX = 8;
/** A short press starts a drag, so a swipe still scrolls the board. */
const TOUCH_DRAG = { delay: 220, tolerance: 8 };

/** A card under the pointer wins over its column. */
const detectCollision: CollisionDetection = (args) => {
  const underPointer = pointerWithin(args);
  const card = underPointer.find(({ id }) => String(id).startsWith("card:"));
  if (card) return [card];
  return underPointer.length > 0 ? underPointer : closestCorners(args);
};

const BoardToolbar = ({
  archivedCount,
  hasIdeas,
}: {
  readonly archivedCount: number;
  readonly hasIdeas: boolean;
}) => (
  <div className="flex items-center justify-between gap-2 px-4 pt-3 max-md:pb-2">
    {hasIdeas && <NewIdeaDialog />}
    <Button variant="ghost" className="ml-auto" asChild>
      <Link href={archivePath}>
        <ArchiveIcon />
        Archyvas ({archivedCount})
      </Link>
    </Button>
  </div>
);

export const BoardPage = () => {
  const allIdeas = useAllRows("idea");
  const summaryOf = useCardSummaries();
  const actions = useIdeaActions(allIdeas);
  const pager = useColumnPager();
  const [draggedId, setDraggedId] = useState<IdeaId | null>(null);
  const sensors = useSensors(
    useSensor(MouseSensor, {
      activationConstraint: { distance: MOUSE_DRAG_DISTANCE_PX },
    }),
    useSensor(TouchSensor, { activationConstraint: TOUCH_DRAG }),
  );
  const ideas = useMemo(() => allIdeas.filter(({ isArchived }) => !isArchived), [allIdeas]);
  const columns = useMemo(() => {
    const groups = Map.groupBy(ideas.toSorted(comparePositions), ({ status }) => status);
    return (status: IdeaStatus): ReadonlyArray<Idea> => groups.get(status) ?? [];
  }, [ideas]);

  const finishDrag = ({ active, over }: DragEndEvent): void => {
    setDraggedId(null);
    const target = over?.data.current as BoardTarget | undefined;
    if (target) void actions.move(active.id as IdeaId, target);
  };
  const dragged = ideas.find(({ id }) => id === draggedId);

  return (
    <DndContext
      sensors={sensors}
      collisionDetection={detectCollision}
      onDragStart={({ active }) => setDraggedId(active.id as IdeaId)}
      onDragEnd={finishDrag}
      onDragCancel={() => setDraggedId(null)}
    >
      <StatusNotice />
      <BoardToolbar archivedCount={allIdeas.length - ideas.length} hasIdeas={ideas.length > 0} />
      {ideas.length === 0 && <FirstRun />}
      <ColumnIndicator
        current={pager.current}
        show={pager.show}
        countOf={(status) => columns(status).length}
      />
      <main
        ref={pager.scroller}
        onScroll={pager.onScroll}
        data-column-pager
        className={cn(
          "relative flex min-h-0 flex-1 gap-4 overflow-x-auto overflow-y-hidden overscroll-x-contain p-4 [scrollbar-width:none] md:overflow-x-hidden",
          !dragged && "snap-x snap-mandatory",
        )}
      >
        {IDEA_STATUSES.map((status) => (
          <BoardColumn key={status} status={status} count={columns(status).length}>
            {columns(status).map((idea) => (
              <IdeaCard key={idea.id} idea={idea} summary={summaryOf(idea.id)} actions={actions} />
            ))}
          </BoardColumn>
        ))}
      </main>
      <DragOverlay>
        {dragged && (
          <Card className="w-full max-w-80 rotate-2 gap-0 py-0 shadow-lg">
            <IdeaCardContent idea={dragged} summary={summaryOf(dragged.id)} />
          </Card>
        )}
      </DragOverlay>
    </DndContext>
  );
};
