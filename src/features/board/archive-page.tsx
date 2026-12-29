import { ArchiveIcon, ArchiveRestoreIcon } from "lucide-react";
import { EmptyState } from "@/components/empty-state";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { useAllRows } from "@/db/queries";
import { CardMenu, IdeaCardContent } from "./idea-card";
import { useCardSummaries } from "./use-card-summaries";
import { useIdeaActions } from "./use-idea-actions";

export const ArchivePage = () => {
  const ideas = useAllRows("idea");
  const summaryOf = useCardSummaries();
  const actions = useIdeaActions(ideas);
  const archived = ideas.filter(({ isArchived }) => isArchived).toReversed();
  return (
    <main className="min-h-0 flex-1 overflow-y-auto p-4">
      <h1 className="flex min-h-11 items-center gap-2 text-base font-semibold">
        Archyvas
        <span className="font-normal text-muted-foreground tabular-nums">{archived.length}</span>
      </h1>
      {archived.length === 0 ? (
        <EmptyState icon={ArchiveIcon} title="Archyvas tuščias. Čia atsiras atidėtos idėjos." />
      ) : (
        <ul className="grid items-start gap-3 pt-2 sm:grid-cols-2 lg:grid-cols-4">
          {archived.map((idea) => {
            const summary = summaryOf(idea.id);
            return (
              <li key={idea.id} className="min-w-0">
                <Card className="relative gap-0 py-0 shadow-none">
                  <IdeaCardContent idea={idea} summary={summary} />
                  <CardMenu idea={idea} summary={summary} actions={actions} />
                  <div className="relative z-10 p-3 pt-0">
                    <Button
                      variant="outline"
                      className="w-full"
                      onClick={() => void actions.restore(idea)}
                    >
                      <ArchiveRestoreIcon />
                      Grąžinti
                    </Button>
                  </div>
                </Card>
              </li>
            );
          })}
        </ul>
      )}
    </main>
  );
};
