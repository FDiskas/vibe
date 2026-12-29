import { XIcon } from "lucide-react";
import { useState, type KeyboardEvent, type ReactNode } from "react";
import { cn } from "cn";
import { IconButton } from "@/components/icon-button";
import { Button } from "@/components/ui/button";
import { focusTargetAfter } from "./tile-focus";

const PICTURE_BOX = "h-24 w-32 overflow-hidden rounded-md";

export const TILE_ICON_CLASS = "rounded-full bg-background/90 p-1 text-foreground shadow-xs";

interface LightboxControls {
  readonly close: () => void;
  readonly remove: () => HTMLElement | null;
}

interface ImageTileProps {
  readonly fileName: string;
  readonly picture: ReactNode;
  readonly note: ReactNode;
  /** Shows the full image. Without it the picture is not a button. */
  readonly renderLightbox?: (controls: LightboxControls) => ReactNode;
  readonly onRemove: () => void;
  /** Hides the remove button on the tile. The lightbox still has one. */
  readonly isRemoveInLightboxOnly?: boolean;
  readonly renderMark?: (open: () => void) => ReactNode;
}

/** One image of a strip: its picture, name, size and remove button. */
export const ImageTile = ({
  fileName,
  picture,
  note,
  renderLightbox,
  onRemove,
  isRemoveInLightboxOnly = false,
  renderMark,
}: ImageTileProps) => {
  const [tile, setTile] = useState<HTMLLIElement | null>(null);
  const [isOpen, setIsOpen] = useState(false);
  const open = (): void => setIsOpen(true);

  const remove = (): HTMLElement | null => {
    const nextFocus = tile && focusTargetAfter(tile);
    onRemove();
    return nextFocus;
  };
  const removeOnDelete = (event: KeyboardEvent): void => {
    if (event.key !== "Delete" || isRemoveInLightboxOnly) return;
    event.preventDefault();
    remove()?.focus();
  };

  return (
    <li ref={setTile} className="relative grid w-32 content-start gap-1">
      {renderLightbox ? (
        <Button
          type="button"
          variant="outline"
          className={cn(PICTURE_BOX, "p-0")}
          aria-label={`Atidaryti „${fileName}“`}
          onClick={open}
          onKeyDown={removeOnDelete}
        >
          {picture}
        </Button>
      ) : (
        <div className={PICTURE_BOX}>{picture}</div>
      )}
      {!isRemoveInLightboxOnly && (
        <IconButton
          label={`Pašalinti „${fileName}“`}
          icon={
            <span className={TILE_ICON_CLASS}>
              <XIcon />
            </span>
          }
          className="absolute top-0 right-0 hover:bg-transparent"
          onClick={() => remove()?.focus()}
          onKeyDown={removeOnDelete}
        />
      )}
      {renderMark?.(open)}
      <div className="min-w-0 text-xs leading-snug">
        <p title={fileName} className="-mx-1 truncate px-1">
          {fileName}
        </p>
        <div className="break-words text-muted-foreground">{note}</div>
      </div>
      {isOpen && renderLightbox?.({ close: () => setIsOpen(false), remove })}
    </li>
  );
};
