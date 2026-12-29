import {
  CloudCheckIcon,
  CloudDownloadIcon,
  CloudOffIcon,
  CloudUploadIcon,
  DownloadIcon,
  HardDriveIcon,
  ImageOffIcon,
  Trash2Icon,
  type LucideIcon,
} from "lucide-react";
import { useState } from "react";
import { cn } from "cn";
import { IconButton } from "@/components/icon-button";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Skeleton } from "@/components/ui/skeleton";
import type { Attachment } from "@/db/rows";
import { notifyDownloaded } from "@/lib/download";
import { formatBytes } from "@/lib/format";
import {
  ATTACHMENT_STATE_LABELS,
  useAttachmentState,
  useAttachmentUrl,
  useRemoveAttachment,
  type AttachmentState,
} from "./use-attachments";

const STATE_ICONS: Record<AttachmentState, LucideIcon> = {
  downloading: CloudDownloadIcon,
  uploading: CloudUploadIcon,
  offline: CloudOffIcon,
  synced: CloudCheckIcon,
  local: HardDriveIcon,
};

interface AttachmentImageProps {
  readonly attachment: Attachment;
  readonly className?: string;
}

export const AttachmentImage = ({ attachment, className }: AttachmentImageProps) => {
  const { url, error } = useAttachmentUrl(attachment);
  if (error) {
    return (
      <span
        className={cn("flex items-center justify-center bg-muted text-muted-foreground", className)}
      >
        <ImageOffIcon className="size-5" aria-label="Failas pažeistas" />
      </span>
    );
  }
  if (!url) return <Skeleton className={className} />;
  return <img src={url} alt={attachment.fileName} draggable={false} className={className} />;
};

const AttachmentDialog = ({
  attachment,
  onClose,
}: {
  attachment: Attachment;
  onClose: () => void;
}) => {
  const { url } = useAttachmentUrl(attachment);
  const removeFile = useRemoveAttachment();
  const { fileName, byteSize, width, height } = attachment;
  return (
    <Dialog open onOpenChange={(isOpen) => !isOpen && onClose()}>
      <DialogContent className="sm:max-w-4xl">
        <DialogHeader>
          <DialogTitle className="pr-10 break-all">{fileName}</DialogTitle>
          <DialogDescription>
            {formatBytes(byteSize)}
            {width !== null && height !== null && ` · ${width} × ${height}`}
          </DialogDescription>
        </DialogHeader>
        <AttachmentImage
          attachment={attachment}
          className="max-h-[65vh] min-h-40 w-full rounded-md bg-muted object-contain"
        />
        <DialogFooter>
          <Button
            variant="outline"
            onClick={() => {
              onClose();
              void removeFile(attachment);
            }}
          >
            <Trash2Icon />
            Pašalinti
          </Button>
          {url && (
            <Button asChild>
              <a href={url} download={fileName} onClick={() => notifyDownloaded(fileName)}>
                <DownloadIcon />
                Atsisiųsti
              </a>
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};

const AttachmentTile = ({
  attachment,
  preview,
}: {
  attachment: Attachment;
  preview: Attachment;
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const state = useAttachmentState(attachment);
  const StateIcon = STATE_ICONS[state];
  return (
    <li className="relative">
      <Button
        type="button"
        variant="outline"
        className="h-24 w-32 overflow-hidden p-0"
        aria-label={`Atidaryti „${attachment.fileName}“`}
        onClick={() => setIsOpen(true)}
      >
        <AttachmentImage attachment={preview} className="size-full object-cover" />
      </Button>
      <IconButton
        label={ATTACHMENT_STATE_LABELS[state]}
        icon={
          <span className="rounded-full bg-background/90 p-1 text-muted-foreground shadow-xs">
            <StateIcon />
          </span>
        }
        className="absolute right-0 bottom-0 hover:bg-transparent"
        onClick={() => setIsOpen(true)}
      />
      {isOpen && <AttachmentDialog attachment={attachment} onClose={() => setIsOpen(false)} />}
    </li>
  );
};

interface AttachmentGalleryProps {
  /** Every attachment of the idea, so that thumbnails can be found. */
  readonly attachments: ReadonlyArray<Attachment>;
  readonly attachedToId: string;
}

export const AttachmentGallery = ({ attachments, attachedToId }: AttachmentGalleryProps) => {
  const shown = attachments.filter(
    (attachment) =>
      attachment.attachedToId === attachedToId && attachment.ownerKind !== "thumbnail",
  );
  if (shown.length === 0) return null;
  return (
    <ul className="flex flex-wrap gap-2">
      {shown.map((attachment) => (
        <AttachmentTile
          key={attachment.id}
          attachment={attachment}
          preview={
            attachments.find(({ id }) => id === attachment.thumbnailAttachmentId) ?? attachment
          }
        />
      ))}
    </ul>
  );
};
