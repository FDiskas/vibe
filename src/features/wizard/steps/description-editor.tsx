import { CheckIcon } from "lucide-react";
import { ActionButton } from "@/components/action-button";
import { MarkdownEditor } from "@/components/markdown/markdown-editor";
import { Button } from "@/components/ui/button";
import type { Proposal } from "@/db/rows";
import type { Draft } from "@/lib/use-draft";
import { StepFrame } from "../step-frame";
import { useConfirmDescription } from "./use-confirm-description";

interface DescriptionEditorProps {
  readonly draft: Draft;
  readonly proposal: Proposal | null;
  readonly onClose: () => void;
}

/** The way without AI: the user's own text becomes the confirmed description. */
export const DescriptionEditor = ({ draft, proposal, onClose }: DescriptionEditorProps) => {
  const confirmText = useConfirmDescription();
  const text = draft.text.trim();
  const confirm = (): void => {
    void confirmText(text, proposal);
    onClose();
  };
  return (
    <StepFrame
      title="Pataisykite aprašymą"
      primary={
        <ActionButton disabledReason={text === "" ? "Aprašymas tuščias" : null} onClick={confirm}>
          <CheckIcon />
          Patvirtinti
        </ActionButton>
      }
      secondary={
        <Button variant="ghost" onClick={onClose}>
          Atšaukti
        </Button>
      }
    >
      <MarkdownEditor label="Aprašymas" value={draft.text} onChange={draft.setText} />
    </StepFrame>
  );
};
