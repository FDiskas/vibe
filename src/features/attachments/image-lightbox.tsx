import { DownloadIcon, Trash2Icon } from "lucide-react";
import { useRef, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { notifyDownloaded } from "@/lib/download";
import { ImageSizeText } from "./image-size-text";

export const LIGHTBOX_IMAGE_CLASS =
  "max-h-[65vh] min-h-40 w-full rounded-md bg-muted object-contain";

export interface ImageFacts {
  readonly fileName: string;
  readonly byteSize: number;
  readonly originalByteSize: number | null;
  readonly width: number | null;
  readonly height: number | null;
}

interface ImageLightboxProps {
  readonly facts: ImageFacts;
  /** Null while the content is not on this device yet. */
  readonly url: string | null;
  readonly onClose: () => void;
  /** Removes the image and returns the control that takes the focus after it. */
  readonly onRemove: () => HTMLElement | null;
  readonly children: ReactNode;
}

export const ImageLightbox = ({
  facts: { fileName, byteSize, originalByteSize, width, height },
  url,
  onClose,
  onRemove,
  children,
}: ImageLightboxProps) => {
  const nextFocus = useRef<HTMLElement | null>(null);
  return (
    <Dialog open onOpenChange={(isOpen) => !isOpen && onClose()}>
      <DialogContent
        className="sm:max-w-4xl"
        onCloseAutoFocus={(event) => {
          if (!nextFocus.current) return;
          event.preventDefault();
          nextFocus.current.focus();
        }}
      >
        <DialogHeader>
          <DialogTitle className="pr-10 break-all">{fileName}</DialogTitle>
          <DialogDescription>
            <ImageSizeText byteSize={byteSize} originalByteSize={originalByteSize} />
            {width !== null && height !== null && ` · ${width} × ${height}`}
          </DialogDescription>
        </DialogHeader>
        {children}
        <DialogFooter>
          <Button
            type="button"
            variant="outline"
            onClick={() => {
              nextFocus.current = onRemove();
              onClose();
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
