import { FileWarningIcon, Loader2Icon } from "lucide-react";
import { ImageLightbox, LIGHTBOX_IMAGE_CLASS } from "./image-lightbox";
import { ImageSizeText } from "./image-size-text";
import { ImageTile } from "./image-tile";
import type { TrayImage } from "./image-tray";
import type { PreparedImage } from "./prepare-image";
import { usePickedFileUrl } from "./use-attachment-content";

interface ReadyTileProps {
  readonly image: PreparedImage;
  readonly onRemove: () => void;
}

const ReadyTile = ({
  image: { file, size, sha256, originalByteSize },
  onRemove,
}: ReadyTileProps) => {
  const url = usePickedFileUrl(file, sha256);
  const facts = { fileName: file.name, byteSize: file.size, originalByteSize, ...size };
  const pictureOf = (className: string) =>
    url && <img src={url} alt={file.name} draggable={false} className={className} />;
  return (
    <ImageTile
      fileName={file.name}
      picture={pictureOf("size-full object-cover")}
      note={<ImageSizeText {...facts} />}
      onRemove={onRemove}
      renderLightbox={({ close, remove }) => (
        <ImageLightbox facts={facts} url={url} onClose={close} onRemove={remove}>
          {pictureOf(LIGHTBOX_IMAGE_CLASS)}
        </ImageLightbox>
      )}
    />
  );
};

interface StagedTileProps {
  readonly image: TrayImage;
  readonly onRemove: () => void;
}

/** An image that is not in the database yet. Its preview comes from the picked file. */
export const StagedTile = ({ image, onRemove }: StagedTileProps) => {
  if (image.state === "ready") return <ReadyTile image={image.image} onRemove={onRemove} />;
  const fileName = image.file.name;
  if (image.state === "loading") {
    return (
      <ImageTile
        fileName={fileName}
        onRemove={onRemove}
        note={<span role="status">Ruošiama…</span>}
        picture={
          <span className="flex size-full items-center justify-center rounded-md bg-muted text-muted-foreground">
            <Loader2Icon className="size-5 animate-spin" aria-hidden />
          </span>
        }
      />
    );
  }
  return (
    <ImageTile
      fileName={fileName}
      onRemove={onRemove}
      note={
        <span role="alert" className="text-destructive">
          {image.reason}
        </span>
      }
      picture={
        <span className="flex size-full items-center justify-center rounded-md border border-destructive bg-destructive/10 text-destructive">
          <FileWarningIcon className="size-5" aria-hidden />
        </span>
      }
    />
  );
};
