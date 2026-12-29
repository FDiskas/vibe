import type { ReactNode } from "react";
import type { Attachment } from "@/db/rows";
import { attachmentsOf } from "./attachment-store";
import { StagedTile } from "./staged-tile";
import { previewOf, StoredTile } from "./stored-tile";
import type { StagedImages } from "./use-staged-images";
import type { StoredImages } from "./use-stored-images";

const Strip = ({ children }: { readonly children: ReactNode }) => (
  <ul aria-label="Vaizdai" data-image-strip className="flex min-w-0 flex-wrap gap-2">
    {children}
  </ul>
);

/** Images that wait for a new idea or an unsent comment. */
export const StagedImageStrip = ({
  staged: { images, remove },
}: {
  readonly staged: StagedImages;
}) =>
  images.length > 0 && (
    <Strip>
      {images.map((image) => (
        <StagedTile key={image.id} image={image} onRemove={() => remove(image)} />
      ))}
    </Strip>
  );

/** Images of an idea or an item, with the ones that are still on their way to the database. */
export const StoredImageStrip = ({
  stored: { attachments, shown, pending, removePending },
}: {
  readonly stored: StoredImages;
}) =>
  shown.length + pending.length > 0 && (
    <Strip>
      {shown.map((attachment) => (
        <StoredTile
          key={attachment.id}
          attachment={attachment}
          preview={previewOf(attachment, attachments)}
        />
      ))}
      {pending.map((image) => (
        <StagedTile key={image.id} image={image} onRemove={() => removePending(image)} />
      ))}
    </Strip>
  );

interface SentImagesProps {
  /** Every attachment of the idea, so that thumbnails can be found. */
  readonly attachments: ReadonlyArray<Attachment>;
  readonly attachedToId: string;
}

/** Images of a sent comment. Nobody edits them there, so only the lightbox can remove one. */
export const SentImages = ({ attachments, attachedToId }: SentImagesProps) => {
  const shown = attachmentsOf(attachments, attachedToId);
  return (
    shown.length > 0 && (
      <Strip>
        {shown.map((attachment) => (
          <StoredTile
            key={attachment.id}
            attachment={attachment}
            preview={previewOf(attachment, attachments)}
            isRemoveInLightboxOnly
          />
        ))}
      </Strip>
    )
  );
};
