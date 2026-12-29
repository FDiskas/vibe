import { SendIcon, XIcon } from "lucide-react";
import { useState } from "react";
import { ActionButton } from "@/components/action-button";
import { DraftNote } from "@/components/draft-note";
import { MarkdownEditor } from "@/components/markdown/markdown-editor";
import { Button } from "@/components/ui/button";
import { useDraft } from "@/lib/use-draft";

interface CommentComposerProps {
  readonly draftName: string;
  readonly label: string;
  /** Why sending is locked now, or null when it is not. */
  readonly lockReason: string | null;
  readonly onSend: (markdown: string, files: ReadonlyArray<File>) => void;
}

export const CommentComposer = ({ draftName, label, lockReason, onSend }: CommentComposerProps) => {
  const draft = useDraft(draftName);
  const [files, setFiles] = useState<ReadonlyArray<File>>([]);
  const isEmpty = draft.text.trim() === "" && files.length === 0;

  const send = (): void => {
    onSend(draft.text.trim(), files);
    draft.clear();
    setFiles([]);
  };

  return (
    <div className="grid min-w-0 gap-2">
      <MarkdownEditor
        label={label}
        placeholder={label}
        value={draft.text}
        onChange={draft.setText}
        onFiles={(added) => setFiles([...files, ...added])}
      />
      {files.length > 0 && (
        <ul className="flex flex-wrap gap-2">
          {files.map((file, index) => (
            <li key={`${file.name}-${index}`} className="max-w-full">
              <Button
                type="button"
                variant="secondary"
                className="max-w-full"
                aria-label={`Nepridėti „${file.name}“`}
                onClick={() => setFiles(files.filter((_, position) => position !== index))}
              >
                <span className="-ml-1 truncate pl-1">{file.name}</span>
                <XIcon />
              </Button>
            </li>
          ))}
        </ul>
      )}
      <div className="flex flex-wrap items-center justify-end gap-2">
        <DraftNote draft={draft} />
        <ActionButton
          variant="outline"
          type="button"
          disabledReason={lockReason ?? (isEmpty ? "Įrašykite tekstą" : null)}
          onClick={send}
        >
          <SendIcon />
          Siųsti
        </ActionButton>
      </div>
    </div>
  );
};
