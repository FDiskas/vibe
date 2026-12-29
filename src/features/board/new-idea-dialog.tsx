import { PlusIcon } from "lucide-react";
import { useState, type ReactElement } from "react";
import { DraftNote } from "@/components/draft-note";
import { MarkdownEditor } from "@/components/markdown/markdown-editor";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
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
      <DialogContent className="max-h-[calc(100dvh-1rem)] overflow-y-auto sm:max-w-2xl">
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
          <MarkdownEditor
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
            <Button type="submit" disabled={title.text.trim() === ""}>
              <PlusIcon />
              Sukurti
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
};
