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
import { ScrollArea, ScrollBar } from "@/components/ui/scroll-area";
import { Card } from "@/components/ui/card";
import { useAllRows } from "@/db/queries";
import type { Idea } from "@/db/rows";
import type { IdeaId } from "@/db/schema";
import { comparePositions } from "@/db/values";
import { IDEA_STATUSES, type IdeaStatus } from "@/shared/statuses";
import { BoardColumn } from "./board-column";
import { summarizeCards, type CardSummary } from "./card-summary";
import { IdeaCard, IdeaCardContent } from "./idea-card";
import type { BoardTarget } from "./idea-store";
import { NewIdeaIconButton, NewIdeaPlaceholder } from "./new-idea-buttons";
import { useDeleteIdea, useMoveIdea } from "./use-idea-actions";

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

export const BoardPage = () => {
  const ideas = useAllRows("idea");
  const questions = useAllRows("question");
  const conflicts = useAllRows("conflict");
  const items = useAllRows("verificationItem");
  const attachments = useAllRows("attachment");
  const jobs = useAllRows("jobLog");
  const [draggedId, setDraggedId] = useState<IdeaId | null>(null);
  const moveIdea = useMoveIdea(ideas);
  const deleteIdea = useDeleteIdea();
  const sensors = useSensors(
    useSensor(MouseSensor, {
      activationConstraint: { distance: MOUSE_DRAG_DISTANCE_PX },
    }),
    useSensor(TouchSensor, { activationConstraint: TOUCH_DRAG }),
  );

  const summaryOf = useMemo(
    (): ((ideaId: string) => CardSummary) =>
      summarizeCards({ questions, conflicts, items, attachments, jobs }),
    [questions, conflicts, items, attachments, jobs],
  );
  const columns = useMemo(() => {
    const groups = Map.groupBy(ideas.toSorted(comparePositions), ({ status }) => status);
    return (status: IdeaStatus): ReadonlyArray<Idea> => groups.get(status) ?? [];
  }, [ideas]);

  const finishDrag = ({ active, over }: DragEndEvent): void => {
    setDraggedId(null);
    const target = over?.data.current as BoardTarget | undefined;
    if (target) moveIdea(active.id as IdeaId, target);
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
      <ScrollArea className="min-h-0 flex-1 [&>[data-slot=scroll-area-viewport]>div]:!h-full">
        <div className="flex h-full w-max gap-3 p-3 pb-5">
          {IDEA_STATUSES.map((status) => (
            <BoardColumn
              key={status}
              status={status}
              count={columns(status).length}
              action={status === "idea" && <NewIdeaIconButton />}
            >
              {columns(status).map((idea) => (
                <IdeaCard
                  key={idea.id}
                  idea={idea}
                  summary={summaryOf(idea.id)}
                  onMove={(next) => moveIdea(idea.id, { status: next, beforeId: null })}
                  onDelete={() => deleteIdea(idea.id)}
                />
              ))}
              {status === "idea" && (
                <li>
                  <NewIdeaPlaceholder />
                </li>
              )}
            </BoardColumn>
          ))}
        </div>
        <ScrollBar className="max-sm:hidden" orientation="horizontal" />
      </ScrollArea>
      <DragOverlay>
        {dragged && (
          <Card className="w-68 rotate-2 gap-0 py-0 shadow-lg">
            <IdeaCardContent idea={dragged} summary={summaryOf(dragged.id)} />
          </Card>
        )}
      </DragOverlay>
    </DndContext>
  );
};
