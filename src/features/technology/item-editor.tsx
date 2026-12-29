import { CheckIcon } from "lucide-react";
import { useId } from "react";
import { ActionButton } from "@/components/action-button";
import { DraftNote } from "@/components/draft-note";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useEvolu } from "@/db/evolu";
import type { TechnologyItem } from "@/db/rows";
import { useDraft } from "@/lib/use-draft";
import { editItem } from "./technology-store";

interface ItemEditorProps {
  readonly item: TechnologyItem;
  readonly onClose: () => void;
}

export const ItemEditor = ({ item, onClose }: ItemEditorProps) => {
  const db = useEvolu();
  const id = useId();
  const choice = useDraft(`technology-choice.${item.id}`, item.choice);
  const reason = useDraft(`technology-reason.${item.id}`, item.reason);
  const isIncomplete = choice.text.trim() === "" || reason.text.trim() === "";
  const clear = (): void => {
    choice.clear();
    reason.clear();
  };
  const save = (): void => {
    editItem(db, item.id, { choice: choice.text.trim(), reason: reason.text.trim() });
    clear();
    onClose();
  };
  return (
    <div className="grid min-w-0 gap-3">
      <div className="grid gap-2">
        <Label htmlFor={`${id}-choice`}>Pasirinkimas</Label>
        <Input
          id={`${id}-choice`}
          className="min-h-11"
          value={choice.text}
          onChange={({ target }) => choice.setText(target.value)}
        />
      </div>
      <div className="grid gap-2">
        <Label htmlFor={`${id}-reason`}>Priežastis</Label>
        <Textarea
          id={`${id}-reason`}
          value={reason.text}
          onChange={({ target }) => reason.setText(target.value)}
        />
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <ActionButton
          disabledReason={isIncomplete ? "Įrašykite pasirinkimą ir priežastį" : null}
          onClick={save}
        >
          <CheckIcon />
          Išsaugoti
        </ActionButton>
        <Button variant="ghost" onClick={onClose}>
          Uždaryti
        </Button>
        <DraftNote draft={{ ...choice, isSaved: choice.isSaved || reason.isSaved, clear }} />
      </div>
    </div>
  );
};
