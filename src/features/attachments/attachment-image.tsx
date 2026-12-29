import { ImageOffIcon } from "lucide-react";
import { cn } from "cn";
import { Skeleton } from "@/components/ui/skeleton";
import type { Attachment } from "@/db/rows";
import { useAttachmentUrl } from "./use-attachment-content";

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
