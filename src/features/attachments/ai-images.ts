import type { Db } from "@/db/evolu";
import type { Attachment } from "@/db/rows";
import { hashBytes } from "@/lib/hash";
import { loadIdeaRows } from "@/db/queries";
import type { IdeaId } from "@/db/schema";
import type { AiImage } from "@/features/ai/ai-request";
import { AI_IMAGE_MAX_DIMENSION, MAX_AI_IMAGES } from "@/shared/limits";
import { isIdeaImage, loadAttachmentBlob } from "./attachment-store";
import { canResize, resizeImage } from "./image-tools";

async function prepare(db: Db, attachment: Attachment): Promise<AiImage | null> {
  const blob = await loadAttachmentBlob(db, attachment);
  if (!blob) return null;
  const resized = await resizeImage(blob, AI_IMAGE_MAX_DIMENSION);
  const bytes = new Uint8Array(await resized.arrayBuffer());
  return {
    attachmentId: attachment.id,
    byteSize: bytes.length,
    sha256: await hashBytes(bytes),
    mimeType: resized.type,
    base64: bytes.toBase64(),
  };
}

/** Never silently substitute a different image, including a different resize. */
export async function restoreImages(
  db: Db,
  ideaId: IdeaId,
  refs: readonly Omit<AiImage, "base64">[],
) {
  const attachments = await loadIdeaRows(db, "attachment", ideaId);
  return Promise.all(
    refs.map(async (ref) => {
      const file = attachments.find((a) => a.id === ref.attachmentId);
      const image = file && (await prepare(db, file));
      if (!image || image.sha256 !== ref.sha256 || image.mimeType !== ref.mimeType)
        throw new Error("Nebėra pradinio vaizdo arba jis pasikeitė.");
      return image;
    }),
  );
}

/** The reference images of an idea that a model can read, at most as many as one request takes. */
export const readableImagesOf = (attachments: ReadonlyArray<Attachment>): Attachment[] =>
  attachments
    .filter((attachment) => isIdeaImage(attachment) && canResize(attachment.mimeType))
    .slice(0, MAX_AI_IMAGES);

/** The reference images of an idea in a size that every provider accepts. */
export const loadIdeaImages = async (db: Db, ideaId: IdeaId): Promise<AiImage[]> => {
  const attachments = readableImagesOf(await loadIdeaRows(db, "attachment", ideaId));
  const images = await Promise.all(attachments.map((attachment) => prepare(db, attachment)));
  return images.filter((image) => image !== null);
};
