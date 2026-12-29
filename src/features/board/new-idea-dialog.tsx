import { PlusIcon } from "lucide-react";
import { useState, type ReactElement } from "react";
import { ActionButton } from "@/components/action-button";
import { DraftNote } from "@/components/draft-note";
import { TitledEditor } from "@/components/markdown/titled-editor";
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
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useEvolu } from "@/db/evolu";
import { useAllRows } from "@/db/queries";
import { useAttachFiles } from "@/features/attachments/use-attachments";
import { useDraft } from "@/lib/use-draft";
import { createIdea } from "./idea-store";

interface NewIdeaDialogProps {
  /** The button that opens the dialog. */
  readonly trigger: ReactElement;
}

export const NewIdeaDialog = ({ trigger }: NewIdeaDialogProps) => {
  const db = useEvolu();
  const ideas = useAllRows("idea");
  const attachFiles = useAttachFiles();
  const [isOpen, setIsOpen] = useState(false);
  const [files, setFiles] = useState<ReadonlyArray<File>>([]);
  const title = useDraft("new-idea-title");
  const description = useDraft("new-idea-description");
  const clear = (): void => {
    title.clear();
    description.clear();
    setFiles([]);
  };

  const save = (): void => {
    const ideaId = createIdea(
      db,
      { title: title.text.trim(), descriptionMarkdown: description.text },
      ideas,
    );
    void attachFiles(files, {
      ideaId,
      ownerKind: "description",
      attachedToId: ideaId,
    });
    clear();
    setIsOpen(false);
  };

  return (
    <Dialog open={isOpen} onOpenChange={setIsOpen}>
      <DialogTrigger asChild>{trigger}</DialogTrigger>
      <DialogContent className={cn(FULL_ON_PHONE, "sm:max-w-2xl")}>
        <form
          className="grid min-w-0 gap-4"
          onSubmit={(event) => {
            event.preventDefault();
            save();
          }}
        >
          <DialogHeader>
            <DialogTitle>Nauja idėja</DialogTitle>
            <DialogDescription>Užtenka kelių sakinių. Tikslinsite vėliau.</DialogDescription>
          </DialogHeader>
          <div className="grid gap-2">
            <Label htmlFor="idea-title">Pavadinimas</Label>
            <Input
              id="idea-title"
              autoComplete="off"
              value={title.text}
              onChange={(event) => title.setText(event.target.value)}
            />
          </div>
          <TitledEditor
            label="Aprašymas"
            placeholder="Kam tai skirta ir kokią problemą sprendžia?"
            value={description.text}
            onChange={description.setText}
            onFiles={(added) => setFiles([...files, ...added])}
          />
          {files.length > 0 && (
            <p className="text-sm break-words text-muted-foreground">
              Vaizdai: {files.map(({ name }) => name).join(", ")}
            </p>
          )}
          <DialogFooter className="items-center">
            <DraftNote
              draft={{
                ...title,
                isSaved: title.isSaved || description.isSaved,
                clear,
              }}
            />
            <ActionButton
              type="submit"
              disabledReason={title.text.trim() === "" ? "Įrašykite pavadinimą" : null}
            >
              <PlusIcon />
              Sukurti
            </ActionButton>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
};
