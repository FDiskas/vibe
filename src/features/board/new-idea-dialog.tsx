import { ArrowRightIcon, PlusIcon } from "lucide-react";
import { useState, type SyntheticEvent } from "react";
import { ideaPath, navigate } from "@/app/router";
import { ActionButton } from "@/components/action-button";
import { DraftNote } from "@/components/draft-note";
import { transferredFiles } from "@/components/markdown/transferred-files";
import { Button } from "@/components/ui/button";
import {
  FULL_ON_PHONE,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { cn } from "cn";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useEvolu } from "@/db/evolu";
import { useAllRows } from "@/db/queries";
import { AttachButton } from "@/features/attachments/attach-button";
import { StagedImageStrip } from "@/features/attachments/image-strip";
import {
  IMAGES_LOADING,
  useStagedImages,
  useStoreImages,
} from "@/features/attachments/use-staged-images";
import { useDraft } from "@/lib/use-draft";
import { createIdea } from "./idea-store";
import { titleFromText } from "./idea-title";

const EXAMPLE =
  "Pavyzdžiui: „Programėlė bėgikams, kuri pati perkelia treniruotes, kai susergi arba neturi laiko.“";

/** One field. The first question opens right after it, so nothing else is asked here. */
export const NewIdeaDialog = () => {
  const db = useEvolu();
  const ideas = useAllRows("idea");
  const storeImages = useStoreImages();
  const staged = useStagedImages();
  const [isOpen, setIsOpen] = useState(false);
  const thought = useDraft("new-idea-description");
  const text = thought.text.trim();

  const start = (): void => {
    const ideaId = createIdea(
      db,
      { title: titleFromText(text), descriptionMarkdown: text, isTitleGenerated: true },
      ideas,
    );
    void storeImages(staged.ready, {
      ideaId,
      ownerKind: "description",
      attachedToId: ideaId,
    });
    thought.clear();
    staged.clear();
    setIsOpen(false);
    navigate(ideaPath(ideaId));
  };

  /** Without this the browser leaves the app and opens a dropped file. */
  const takeFiles = (event: SyntheticEvent, data: DataTransfer): void => {
    const files = transferredFiles(data);
    if (files.length === 0) return;
    event.preventDefault();
    staged.add(files);
  };

  const missing = text === "" ? "Parašykite bent vieną sakinį" : null;

  return (
    <Dialog open={isOpen} onOpenChange={setIsOpen}>
      <DialogTrigger asChild>
        <Button>
          <PlusIcon />
          Nauja idėja
        </Button>
      </DialogTrigger>
      <DialogContent className={cn(FULL_ON_PHONE, "sm:max-w-xl")}>
        <form
          className="grid min-w-0 content-start gap-4"
          onSubmit={(event) => {
            event.preventDefault();
            start();
          }}
        >
          <DialogHeader>
            <DialogTitle>Nauja idėja</DialogTitle>
            <DialogDescription>
              Užtenka vieno sakinio. Toliau Amber klaus po vieną klausimą.
            </DialogDescription>
          </DialogHeader>
          <div className="grid min-w-0 gap-2">
            <Label htmlFor="new-idea">Aprašyk mintį savais žodžiais</Label>
            <Textarea
              id="new-idea"
              autoFocus
              aria-describedby="new-idea-example"
              className="max-h-[40dvh] min-h-28 text-base"
              value={thought.text}
              onChange={({ target }) => thought.setText(target.value)}
              onPaste={(event) => takeFiles(event, event.clipboardData)}
              onDrop={(event) => takeFiles(event, event.dataTransfer)}
            />
            <p id="new-idea-example" className="text-sm text-pretty text-muted-foreground">
              {EXAMPLE}
            </p>
          </div>
          <StagedImageStrip staged={staged} />
          <DialogFooter className="flex-row items-center justify-end">
            <div className="mr-auto flex items-center">
              <AttachButton label="Pridėti vaizdą" onFiles={staged.add} />
              <DraftNote draft={thought} />
            </div>
            <ActionButton
              type="submit"
              disabledReason={missing ?? (staged.isLoading ? IMAGES_LOADING : null)}
            >
              Pradėti
              <ArrowRightIcon />
            </ActionButton>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
};
