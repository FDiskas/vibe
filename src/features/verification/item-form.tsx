import { CheckIcon, XIcon } from "lucide-react";
import { ActionButton } from "@/components/action-button";
import { DraftNote } from "@/components/draft-note";
import { TitledEditor } from "@/components/markdown/titled-editor";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import type { VerificationItem } from "@/db/rows";
import { useDraft } from "@/lib/use-draft";

type ItemText = Pick<VerificationItem, "title" | "detailMarkdown" | "fixPromptMarkdown">;

interface ItemFormProps {
  readonly draftName: string;
  readonly initial?: ItemText;
  readonly onSave: (text: ItemText) => void;
  readonly onClose: () => void;
}

export const ItemForm = ({ draftName, initial, onSave, onClose }: ItemFormProps) => {
  const title = useDraft(`item-title.${draftName}`, initial?.title);
  const detail = useDraft(`item-detail.${draftName}`, initial?.detailMarkdown);
  const fixPrompt = useDraft(`item-fix.${draftName}`, initial?.fixPromptMarkdown);
  const clear = (): void => {
    title.clear();
    detail.clear();
    fixPrompt.clear();
  };
  const isSaved = title.isSaved || detail.isSaved || fixPrompt.isSaved;
  return (
    <form
      className="grid min-w-0 gap-3 rounded-md border p-3"
      onSubmit={(event) => {
        event.preventDefault();
        onSave({
          title: title.text.trim(),
          detailMarkdown: detail.text,
          fixPromptMarkdown: fixPrompt.text,
        });
        clear();
        onClose();
      }}
    >
      <div className="grid gap-2">
        <Label htmlFor={`title-${draftName}`}>Problema</Label>
        <Input
          id={`title-${draftName}`}
          autoFocus
          autoComplete="off"
          value={title.text}
          onChange={(event) => title.setText(event.target.value)}
        />
      </div>
      <TitledEditor label="Detalės" value={detail.text} onChange={detail.setText} />
      <div className="grid gap-2">
        <Label htmlFor={`fix-${draftName}`}>Pataisymo užklausa</Label>
        <Textarea
          id={`fix-${draftName}`}
          value={fixPrompt.text}
          onChange={(event) => fixPrompt.setText(event.target.value)}
        />
      </div>
      <div className="flex flex-wrap items-center justify-end gap-2">
        <DraftNote draft={{ ...title, isSaved, clear }} />
        <Button
          type="button"
          variant="ghost"
          onClick={() => {
            clear();
            onClose();
          }}
        >
          <XIcon />
          Atšaukti
        </Button>
        <ActionButton
          type="submit"
          disabledReason={title.text.trim() === "" ? "Įrašykite problemą" : null}
        >
          <CheckIcon />
          Įrašyti
        </ActionButton>
      </div>
    </form>
  );
};
