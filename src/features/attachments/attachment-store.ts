import { createIdFromString } from "@evolu/common";
import type { Db } from "@/db/evolu";
import { loadAllRows, loadChunks, loadIdeaRows } from "@/db/queries";
import type { Attachment } from "@/db/rows";
import type { AttachmentId, IdeaId } from "@/db/schema";
import { toFlag, toNumber } from "@/db/values";
import { announce } from "@/features/automation/events";
import { hashBytes } from "@/lib/hash";
import { THUMBNAIL_MAX_DIMENSION } from "@/shared/limits";
import type { AttachmentOwnerKind } from "@/shared/statuses";
import { countChunks, joinChunks, splitIntoChunks } from "./chunks";
import { hashesOf } from "./content-hashes";
import { canResize, isImage, readImageSize, resizeImage, type ImageSize } from "./image-tools";
import type { PreparedImage } from "./prepare-image";

export interface AttachmentOwner {
  readonly ideaId: IdeaId;
  readonly ownerKind: Exclude<AttachmentOwnerKind, "thumbnail">;
  readonly attachedToId: string;
}

/** The id of the shared content, so equal files on any device use the same chunks. */
export const contentIdOf = (sha256: string): AttachmentId =>
  createIdFromString<"Attachment">(`content:${sha256}`);

const chunkIdOf = (sha256: string, index: number) =>
  createIdFromString<"AttachmentChunk">(`chunk:${sha256}:${index}`);

const storeContent = async (db: Db, blob: Blob): Promise<{ sha256: string; byteSize: number }> => {
  const bytes = new Uint8Array(await blob.arrayBuffer());
  const sha256 = await hashBytes(bytes);
  const attachmentId = contentIdOf(sha256);
  const stored = await loadChunks(db, attachmentId);
  if (stored.length < countChunks(bytes.length)) {
    for (const { index, dataBase64 } of splitIntoChunks(bytes)) {
      db.upsert("attachmentChunk", {
        id: chunkIdOf(sha256, index),
        attachmentId,
        index: toNumber(index),
        dataBase64,
        isDeleted: toFlag(false),
      });
    }
  }
  return { sha256, byteSize: bytes.length };
};

const insertAttachment = async (
  db: Db,
  file: File,
  details: Pick<
    Attachment,
    | "ideaId"
    | "ownerKind"
    | "attachedToId"
    | "thumbnailAttachmentId"
    | "originalByteSize"
    | "originalSha256"
  > & {
    readonly size: ImageSize | null;
  },
): Promise<AttachmentId> => {
  const { sha256, byteSize } = await storeContent(db, file);
  const { size, ...owner } = details;
  return db.insert("attachment", {
    ...owner,
    fileName: file.name,
    mimeType: file.type || "application/octet-stream",
    byteSize: toNumber(byteSize),
    sha256,
    width: size && toNumber(size.width),
    height: size && toNumber(size.height),
  }).id;
};

const addThumbnail = async (
  db: Db,
  file: File,
  { ideaId, attachedToId }: AttachmentOwner,
): Promise<AttachmentId | null> => {
  if (!canResize(file.type)) return null;
  const blob = await resizeImage(file, THUMBNAIL_MAX_DIMENSION);
  return insertAttachment(db, new File([blob], file.name, { type: blob.type }), {
    ideaId,
    attachedToId,
    ownerKind: "thumbnail",
    thumbnailAttachmentId: null,
    originalByteSize: null,
    originalSha256: null,
    size: await readImageSize(blob),
  });
};

/** Only the images of the description are reference images. */
const announceImages = ({ ideaId, ownerKind }: Pick<Attachment, "ideaId" | "ownerKind">): void => {
  if (ownerKind === "description") announce({ event: "images-changed", ideaId });
};

export const addAttachment = async (
  db: Db,
  { file, size, sha256, originalByteSize, originalSha256 }: PreparedImage,
  owner: AttachmentOwner,
): Promise<AttachmentId> => {
  const isReduced = sha256 !== originalSha256;
  const id = await insertAttachment(db, file, {
    ...owner,
    size,
    thumbnailAttachmentId: await addThumbnail(db, file, owner),
    originalByteSize: isReduced ? toNumber(originalByteSize) : null,
    originalSha256: isReduced ? originalSha256 : null,
  });
  announceImages(owner);
  return id;
};

/** The files of one idea, comment or item, without the thumbnails that belong to them. */
export const attachmentsOf = (
  attachments: ReadonlyArray<Attachment>,
  attachedToId: string,
): Attachment[] =>
  attachments.filter(
    (attachment) =>
      attachment.attachedToId === attachedToId && attachment.ownerKind !== "thumbnail",
  );

export const loadAttachmentsOf = async (
  db: Db,
  { ideaId, attachedToId }: Pick<Attachment, "ideaId" | "attachedToId">,
): Promise<Attachment[]> =>
  attachmentsOf(await loadIdeaRows(db, "attachment", ideaId), attachedToId);

/** True when the user added the same image again after this one was removed. */
export const hasLiveCopy = async (db: Db, removed: Attachment): Promise<boolean> => {
  const hashes = new Set(hashesOf(removed));
  const live = await loadAttachmentsOf(db, removed);
  return live.some((attachment) => hashesOf(attachment).some((hash) => hashes.has(hash)));
};

/** Content that no attachment uses any more. */
export const findUnusedHashes = (
  removed: ReadonlyArray<Pick<Attachment, "id" | "sha256">>,
  all: ReadonlyArray<Pick<Attachment, "id" | "sha256">>,
): string[] => {
  const removedIds = new Set(removed.map(({ id }) => id));
  const used = new Set(all.filter(({ id }) => !removedIds.has(id)).map(({ sha256 }) => sha256));
  return [...new Set(removed.map(({ sha256 }) => sha256))].filter((sha256) => !used.has(sha256));
};

/** Deletes the attachment with its thumbnail and returns a function that brings both back. */
export const removeAttachment = async (db: Db, attachment: Attachment): Promise<() => void> => {
  const all = await loadAllRows(db, "attachment");
  const removed = all.filter(
    ({ id }) => id === attachment.id || id === attachment.thumbnailAttachmentId,
  );
  const unused = findUnusedHashes(removed, all).map((sha256) => ({
    sha256,
    byteSize: removed.find((row) => row.sha256 === sha256)?.byteSize ?? 0,
  }));

  const setDeleted = (isDeleted: boolean): void => {
    for (const { id } of removed) db.update("attachment", { id, isDeleted: toFlag(isDeleted) });
    for (const { sha256, byteSize } of unused) {
      for (let index = 0; index < countChunks(byteSize); index += 1) {
        db.update("attachmentChunk", {
          id: chunkIdOf(sha256, index),
          isDeleted: toFlag(isDeleted),
        });
      }
    }
    announceImages(attachment);
  };
  setDeleted(true);
  return () => setDeleted(false);
};

/** Returns null while the file is still syncing to this device. */
export const loadAttachmentBlob = async (db: Db, attachment: Attachment): Promise<Blob | null> => {
  const chunks = await loadChunks(db, contentIdOf(attachment.sha256));
  const bytes = await joinChunks(chunks, attachment);
  return bytes && new Blob([bytes], { type: attachment.mimeType });
};

export const isIdeaImage = (attachment: Attachment): boolean =>
  attachment.ownerKind === "description" && isImage(attachment);
