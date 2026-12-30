import { PlusIcon } from "lucide-react";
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
} from "@/components/ui/dialog";
import { cn } from "cn";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useEvolu } from "@/db/evolu";
import type { IdeaId } from "@/db/schema";
import { useDraft } from "@/lib/use-draft";
import { useOpenedDialog, type OpenedDialogProps } from "@/lib/use-opened-dialog";
import { addQuestion } from "./question-store";

interface ManualQuestionDialogProps extends OpenedDialogProps {
  readonly ideaId: IdeaId;
}

const ManualQuestionDialog = ({
  ideaId,
  isOpen,
  onOpenChange,
  onCloseAutoFocus,
}: ManualQuestionDialogProps) => {
  const db = useEvolu();
  const title = useDraft(`question-title.${ideaId}`);
  const body = useDraft(`question-body.${ideaId}`);

  const clear = (): void => {
    title.clear();
    body.clear();
  };

  const save = (): void => {
    void addQuestion(db, ideaId, {
      title: title.text.trim(),
      bodyMarkdown: body.text,
    });
    clear();
    onOpenChange(false);
  };

  return (
    <Dialog open={isOpen} onOpenChange={onOpenChange}>
      <DialogContent
        className={cn(FULL_ON_PHONE, "sm:max-w-2xl")}
        onCloseAutoFocus={onCloseAutoFocus}
      >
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
          <TitledEditor label="Paaiškinimas (nebūtina)" value={body.text} onChange={body.setText} />
        </div>
        <DialogFooter className="items-center">
          <DraftNote draft={{ ...title, isSaved: title.isSaved || body.isSaved, clear }} />
          <ActionButton
            disabledReason={title.text.trim() === "" ? "Įrašykite klausimą" : null}
            onClick={save}
          >
            <PlusIcon />
            Pridėti
          </ActionButton>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};

/** The way on without Amber: the user writes the question that matters. */
export const OwnQuestionButton = ({ ideaId }: { readonly ideaId: IdeaId }) => {
  const dialog = useOpenedDialog();
  return (
    <>
      <Button
        variant="link"
        className="px-0 text-muted-foreground"
        onClick={({ currentTarget }) => dialog.open(currentTarget)}
      >
        <PlusIcon />
        Įrašyti klausimą pačiam
      </Button>
      <ManualQuestionDialog ideaId={ideaId} {...dialog.props} />
    </>
  );
};
