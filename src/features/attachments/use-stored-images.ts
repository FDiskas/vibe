import { useCallback, useEffect, useMemo, useSyncExternalStore } from "react";
import { useEvolu, type Db } from "@/db/evolu";
import type { Attachment } from "@/db/rows";
import {
  addAttachment,
  attachmentsOf,
  hasLiveCopy,
  loadAttachmentsOf,
  removeAttachment,
  type AttachmentOwner,
} from "./attachment-store";
import { hashesOf } from "./content-hashes";
import { notifyDuplicates, notifyRemoved } from "./image-notices";
import { createImageTray, type TrayDestination, type TrayImage } from "./image-tray";
import { prepareImage } from "./prepare-image";

const createDestination = (db: Db, owner: AttachmentOwner): TrayDestination => ({
  loadHashes: async () => (await loadAttachmentsOf(db, owner)).flatMap(hashesOf),
  store: (image) => addAttachment(db, image, owner),
  discard: async (storedId) => {
    const stored = (await loadAttachmentsOf(db, owner)).find(({ id }) => id === storedId);
    if (stored) await removeAttachment(db, stored);
  },
});

export const useRemoveAttachment = (): ((attachment: Attachment) => Promise<void>) => {
  const db = useEvolu();
  return useCallback(
    async (attachment) => {
      const bringBack = await removeAttachment(db, attachment);
      const undo = async (): Promise<void> => {
        if (await hasLiveCopy(db, attachment)) notifyDuplicates([attachment.fileName]);
        else bringBack();
      };
      notifyRemoved(() => void undo());
    },
    [db],
  );
};

export interface StoredImages {
  /** Every attachment of the idea, so that thumbnails can be found. */
  readonly attachments: ReadonlyArray<Attachment>;
  readonly shown: ReadonlyArray<Attachment>;
  /** Images that are still being prepared, and files that failed. */
  readonly pending: ReadonlyArray<TrayImage>;
  readonly add: (files: ReadonlyArray<File>) => void;
  readonly removePending: (image: TrayImage) => void;
}

/** Images of something that exists already. Each new one is stored as soon as it is ready. */
export const useStoredImages = (
  { ideaId, ownerKind, attachedToId }: AttachmentOwner,
  attachments: ReadonlyArray<Attachment>,
): StoredImages => {
  const db = useEvolu();
  const tray = useMemo(
    () =>
      createImageTray({
        prepare: prepareImage,
        reportDuplicates: notifyDuplicates,
        destination: createDestination(db, { ideaId, ownerKind, attachedToId }),
      }),
    [db, ideaId, ownerKind, attachedToId],
  );
  const images = useSyncExternalStore(tray.subscribe, tray.read);
  const shown = useMemo(
    () => attachmentsOf(attachments, attachedToId),
    [attachments, attachedToId],
  );
  const shownIds = useMemo(() => new Set<string>(shown.map(({ id }) => id)), [shown]);
  const pending = useMemo(
    () =>
      images.filter(
        (image) => !(image.state === "ready" && image.storedAs && shownIds.has(image.storedAs)),
      ),
    [images, shownIds],
  );
  useEffect(() => {
    if (pending.length < images.length) tray.release(shownIds);
  }, [tray, images, pending, shownIds]);
  return {
    attachments,
    shown,
    pending,
    add: (files) => void tray.add(files),
    removePending: (image) => {
      const undo = tray.remove(image);
      if (image.state !== "failed") notifyRemoved(() => void undo());
    },
  };
};
