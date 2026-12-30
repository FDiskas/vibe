import { SearchXIcon } from "lucide-react";
import { archivePath, boardPath, navigate } from "@/app/router";
import { EmptyState } from "@/components/empty-state";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { useAllRows } from "@/db/queries";
import type { IdeaId } from "@/db/schema";
import { IdeaScreen } from "./idea-screen";

/** Radix focuses the first button, so the title pencil would open with a focus ring and a tooltip. */
const focusDialogItself = (event: Event): void => {
  event.preventDefault();
  if (event.currentTarget instanceof HTMLElement) event.currentTarget.focus();
};

/** The card of the idea gets the focus back. The line above the board can link to it too. */
const focusCard = (event: Event, ideaId: IdeaId): void => {
  const link = document.querySelector<HTMLElement>(`li a[href="/idea/${ideaId}"]`);
  if (!link) return;
  event.preventDefault();
  link.focus();
};

/** The address holds the open idea, so a reload or a shared link opens it again. */
export const IdeaDialog = ({ ideaId }: { readonly ideaId: IdeaId }) => {
  const ideas = useAllRows("idea");
  const idea = ideas.find(({ id }) => id === ideaId);
  const close = (): void => navigate(idea?.isArchived ? archivePath : boardPath);
  return (
    <Dialog open onOpenChange={(isOpen) => !isOpen && close()}>
      <DialogContent
        className="top-0 flex h-[calc(100dvh-var(--notice-space))] max-h-none w-full max-w-full translate-y-0 flex-col gap-0 overflow-hidden rounded-none p-0 sm:top-6 sm:h-[calc(100dvh-3rem-max(0px,var(--notice-space)-1.5rem))] sm:max-w-3xl sm:rounded-lg"
        onOpenAutoFocus={focusDialogItself}
        onCloseAutoFocus={(event) => focusCard(event, ideaId)}
      >
        {idea ? (
          <IdeaScreen key={idea.id} idea={idea} ideas={ideas} />
        ) : (
          <div className="flex flex-1 items-center justify-center">
            <DialogTitle className="sr-only">Idėja nerasta</DialogTitle>
            <DialogDescription className="sr-only">Šios idėjos nėra lentoje</DialogDescription>
            <EmptyState
              icon={SearchXIcon}
              title="Šios idėjos čia nėra. Ji gali būti šiukšlinėje arba dar sinchronizuojama."
            />
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
};
