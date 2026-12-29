import { CheckIcon, FileTextIcon, ImagePlusIcon, PencilIcon, XIcon } from "lucide-react";
import { useRef, useState } from "react";
import { DraftNote } from "@/components/draft-note";
import { EmptyState } from "@/components/empty-state";
import { MarkdownEditor } from "@/components/markdown/markdown-editor";
import { MarkdownView } from "@/components/markdown/markdown-view";
import { Button } from "@/components/ui/button";
import { useEvolu } from "@/db/evolu";
import type { Attachment, Idea } from "@/db/rows";
import { AttachmentGallery } from "@/features/attachments/attachment-gallery";
import { useAttachFiles } from "@/features/attachments/use-attachments";
import { updateDescription } from "@/features/board/idea-store";
import { useDraft } from "@/lib/use-draft";

interface DescriptionSectionProps {
  readonly idea: Idea;
  readonly attachments: ReadonlyArray<Attachment>;
}

export const DescriptionSection = ({ idea, attachments }: DescriptionSectionProps) => {
  const db = useEvolu();
  const attachFiles = useAttachFiles();
  const fileInput = useRef<HTMLInputElement>(null);
  const draft = useDraft(`description.${idea.id}`, idea.descriptionMarkdown);
  const [isEditing, setIsEditing] = useState(draft.isSaved);
  const attach = (files: ReadonlyArray<File>) =>
    void attachFiles(files, {
      ideaId: idea.id,
      ownerKind: "description",
      attachedToId: idea.id,
    });
  const close = (): void => {
    draft.clear();
    setIsEditing(false);
  };

  return (
    <div className="grid min-w-0 gap-3">
      {isEditing ? (
        <>
          <MarkdownEditor
            label="Aprašymas"
            value={draft.text}
            onChange={draft.setText}
            onFiles={attach}
          />
          <div className="flex flex-wrap items-center justify-end gap-2">
            <DraftNote draft={draft} />
            <Button variant="ghost" onClick={close}>
              <XIcon />
              Atšaukti
            </Button>
            <Button
              onClick={() => {
                updateDescription(db, idea, draft.text);
                close();
              }}
            >
              <CheckIcon />
              Įrašyti
            </Button>
          </div>
        </>
      ) : (
        <>
          {idea.descriptionMarkdown ? (
            <MarkdownView markdown={idea.descriptionMarkdown} />
          ) : (
            <EmptyState icon={FileTextIcon} title="Aprašymo dar nėra" />
          )}
        </>
      )}
      <AttachmentGallery attachments={attachments} attachedToId={idea.id} />
      {!isEditing && (
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" onClick={() => setIsEditing(true)}>
            <PencilIcon />
            Redaguoti
          </Button>
          <Button variant="outline" onClick={() => fileInput.current?.click()}>
            <ImagePlusIcon />
            Pridėti vaizdą
          </Button>
          <input
            ref={fileInput}
            type="file"
            accept="image/*"
            multiple
            hidden
            aria-hidden
            tabIndex={-1}
            onChange={(event) => {
              attach([...(event.target.files ?? [])]);
              event.target.value = "";
            }}
          />
        </div>
      )}
    </div>
  );
};
