import { PlusIcon } from "lucide-react";
import { useState } from "react";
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
import type { IdeaId } from "@/db/schema";
import { useDraft } from "@/lib/use-draft";
import { addQuestion } from "./question-store";

export const ManualQuestionDialog = ({ ideaId }: { readonly ideaId: IdeaId }) => {
  const db = useEvolu();
  const [isOpen, setIsOpen] = useState(false);
  const title = useDraft(`question-title.${ideaId}`);
  const body = useDraft(`question-body.${ideaId}`);

  const save = (): void => {
    void addQuestion(db, ideaId, {
      title: title.text.trim(),
      bodyMarkdown: body.text,
    });
    title.clear();
    body.clear();
    setIsOpen(false);
  };

  return (
    <Dialog open={isOpen} onOpenChange={setIsOpen}>
      <DialogTrigger asChild>
        <Button variant="outline">
          <PlusIcon />
          Klausimas ranka
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>Naujas klausimas</DialogTitle>
          <DialogDescription>
            Klausimą galėsite aptarti su Amber ir priimti sprendimą.
          </DialogDescription>
        </DialogHeader>
        <div className="grid min-w-0 gap-4">
          <div className="grid gap-2">
            <Label htmlFor="question-title">Klausimas</Label>
            <Input
              id="question-title"
              value={title.text}
              onChange={(event) => title.setText(event.target.value)}
            />
          </div>
          <MarkdownEditor
            label="Paaiškinimas (nebūtina)"
            placeholder="Paaiškinimas (nebūtina)"
            value={body.text}
            onChange={body.setText}
          />
        </div>
        <DialogFooter className="items-center">
          <DraftNote draft={title.isSaved ? title : body} />
          <Button disabled={title.text.trim() === ""} onClick={save}>
            <PlusIcon />
            Pridėti
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};
