import { SendIcon } from "lucide-react";
import { ActionButton } from "@/components/action-button";
import { DraftNote } from "@/components/draft-note";
import { MarkdownEditor } from "@/components/markdown/markdown-editor";
import { StagedImageStrip } from "@/features/attachments/image-strip";
import type { PreparedImage } from "@/features/attachments/prepare-image";
import { IMAGES_LOADING, useStagedImages } from "@/features/attachments/use-staged-images";
import { useDraft } from "@/lib/use-draft";

interface CommentComposerProps {
  readonly draftName: string;
  readonly label: string;
  /** Why sending is locked now, or null when it is not. */
  readonly lockReason: string | null;
  readonly onSend: (markdown: string, images: ReadonlyArray<PreparedImage>) => void;
}

export const CommentComposer = ({ draftName, label, lockReason, onSend }: CommentComposerProps) => {
  const draft = useDraft(draftName);
  const staged = useStagedImages();
  const isEmpty = draft.text.trim() === "" && staged.ready.length === 0;
  const missing = staged.isLoading ? IMAGES_LOADING : isEmpty ? "Įrašykite tekstą" : null;

  const send = (): void => {
    onSend(draft.text.trim(), staged.ready);
    draft.clear();
    staged.clear();
  };

  return (
    <div className="grid min-w-0 gap-2">
      <MarkdownEditor
        label={label}
        placeholder={label}
        value={draft.text}
        onChange={draft.setText}
        onFiles={staged.add}
      />
      <StagedImageStrip staged={staged} />
      <div className="flex flex-wrap items-center justify-end gap-2">
        <DraftNote draft={draft} />
        <ActionButton
          variant="outline"
          type="button"
          disabledReason={lockReason ?? missing}
          onClick={send}
        >
          <SendIcon />
          Siųsti
        </ActionButton>
      </div>
    </div>
  );
};
