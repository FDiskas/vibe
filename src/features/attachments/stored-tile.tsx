import {
  CloudCheckIcon,
  CloudDownloadIcon,
  CloudOffIcon,
  CloudUploadIcon,
  HardDriveIcon,
  type LucideIcon,
} from "lucide-react";
import { cn } from "cn";
import { IconButton } from "@/components/icon-button";
import type { Attachment } from "@/db/rows";
import { AttachmentImage } from "./attachment-image";
import { ImageLightbox, LIGHTBOX_IMAGE_CLASS } from "./image-lightbox";
import { ImageSizeText } from "./image-size-text";
import { ImageTile, TILE_ICON_CLASS } from "./image-tile";
import {
  ATTACHMENT_STATE_LABELS,
  useAttachmentState,
  useAttachmentUrl,
  type AttachmentState,
} from "./use-attachment-content";
import { useRemoveAttachment } from "./use-stored-images";

const STATE_ICONS: Record<AttachmentState, LucideIcon> = {
  downloading: CloudDownloadIcon,
  uploading: CloudUploadIcon,
  offline: CloudOffIcon,
  synced: CloudCheckIcon,
  local: HardDriveIcon,
};

interface SyncMarkProps {
  readonly attachment: Attachment;
  readonly onOpen: () => void;
}

const SyncMark = ({ attachment, onOpen }: SyncMarkProps) => {
  const state = useAttachmentState(attachment);
  const StateIcon = STATE_ICONS[state];
  return (
    <IconButton
      label={ATTACHMENT_STATE_LABELS[state]}
      icon={
        <span className={cn(TILE_ICON_CLASS, "text-muted-foreground")}>
          <StateIcon />
        </span>
      }
      className="absolute top-13 right-0 hover:bg-transparent"
      onClick={onOpen}
    />
  );
};

interface StoredLightboxProps {
  readonly attachment: Attachment;
  readonly onClose: () => void;
  readonly onRemove: () => HTMLElement | null;
}

const StoredLightbox = ({ attachment, onClose, onRemove }: StoredLightboxProps) => {
  const { url } = useAttachmentUrl(attachment);
  return (
    <ImageLightbox facts={attachment} url={url} onClose={onClose} onRemove={onRemove}>
      <AttachmentImage attachment={attachment} className={LIGHTBOX_IMAGE_CLASS} />
    </ImageLightbox>
  );
};

interface StoredTileProps {
  readonly attachment: Attachment;
  /** The small copy, or the attachment itself when it has none. */
  readonly preview: Attachment;
  readonly isRemoveInLightboxOnly?: boolean;
}

/** An image from the database. */
export const StoredTile = ({
  attachment,
  preview,
  isRemoveInLightboxOnly = false,
}: StoredTileProps) => {
  const removeAttachment = useRemoveAttachment();
  return (
    <ImageTile
      fileName={attachment.fileName}
      picture={<AttachmentImage attachment={preview} className="size-full object-cover" />}
      note={<ImageSizeText {...attachment} />}
      onRemove={() => void removeAttachment(attachment)}
      isRemoveInLightboxOnly={isRemoveInLightboxOnly}
      renderMark={(open) => <SyncMark attachment={attachment} onOpen={open} />}
      renderLightbox={({ close, remove }) => (
        <StoredLightbox attachment={attachment} onClose={close} onRemove={remove} />
      )}
    />
  );
};

export const previewOf = (
  attachment: Attachment,
  attachments: ReadonlyArray<Attachment>,
): Attachment =>
  attachments.find(({ id }) => id === attachment.thumbnailAttachmentId) ?? attachment;
