import { PlusIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { NewIdeaDialog } from "./new-idea-dialog";

const LABEL = "Nauja idėja";

export const NewIdeaIconButton = () => (
  <NewIdeaDialog
    trigger={
      <Button variant="ghost" size="icon" className="-mr-1" aria-label={LABEL}>
        <PlusIcon />
      </Button>
    }
  />
);

/** Looks like an empty card at the end of the list. */
export const NewIdeaPlaceholder = () => (
  <NewIdeaDialog
    trigger={
      <Button
        variant="ghost"
        className="h-24 w-full rounded-xl border-2 border-dashed border-border text-muted-foreground"
        aria-label={LABEL}
      >
        <PlusIcon className="size-6" />
      </Button>
    }
  />
);
