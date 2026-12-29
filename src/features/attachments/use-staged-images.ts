import { useCallback, useRef, useState, useSyncExternalStore } from "react";
import { useEvolu } from "@/db/evolu";
import { notifyError } from "@/lib/notify";
import { addAttachment, type AttachmentOwner } from "./attachment-store";
import { notifyDuplicates, notifyRemoved } from "./image-notices";
import { createImageTray, readyImages, type TrayImage } from "./image-tray";
import { prepareImage, type PreparedImage } from "./prepare-image";

export interface StagedImages {
  readonly images: ReadonlyArray<TrayImage>;
  readonly ready: ReadonlyArray<PreparedImage>;
  readonly isLoading: boolean;
  readonly add: (files: ReadonlyArray<File>) => void;
  readonly remove: (image: TrayImage) => void;
  readonly clear: () => void;
}

export const IMAGES_LOADING = "Palaukite, kol vaizdai bus paruošti";

/** Images of something that does not exist yet, such as a new idea or an unsent comment. */
export const useStagedImages = (): StagedImages => {
  const [tray] = useState(() =>
    createImageTray({ prepare: prepareImage, reportDuplicates: notifyDuplicates }),
  );
  const images = useSyncExternalStore(tray.subscribe, tray.read);
  const hideUndo = useRef<(() => void) | null>(null);
  return {
    images,
    ready: readyImages(images),
    isLoading: images.some(({ state }) => state === "loading"),
    add: (files) => void tray.add(files),
    remove: (image) => {
      const undo = tray.remove(image);
      if (image.state !== "failed") hideUndo.current = notifyRemoved(() => void undo());
    },
    clear: () => {
      tray.clear();
      // An undo now would put the image into the next idea or comment.
      hideUndo.current?.();
      hideUndo.current = null;
    },
  };
};

export const useStoreImages = (): ((
  images: ReadonlyArray<PreparedImage>,
  owner: AttachmentOwner,
) => Promise<void>) => {
  const db = useEvolu();
  return useCallback(
    async (images, owner) => {
      for (const image of images) {
        try {
          await addAttachment(db, image, owner);
        } catch (error) {
          notifyError(`Nepavyko pridėti „${image.file.name}“`, {
            description: error instanceof Error ? error.message : String(error),
          });
        }
      }
    },
    [db],
  );
};
