import type { Db } from "@/db/evolu";
import { loadIdeaRows } from "@/db/queries";
import type { IdeaId } from "@/db/schema";
import type { AiImage } from "@/features/ai/ai-request";
import { AI_IMAGE_MAX_DIMENSION, MAX_AI_IMAGES } from "@/shared/limits";
import { isIdeaImage, loadAttachmentBlob } from "./attachment-store";
import { canResize, resizeImage } from "./image-tools";

/** The reference images of an idea in a size that every provider accepts. */
export const loadIdeaImages = async (db: Db, ideaId: IdeaId): Promise<AiImage[]> => {
  const attachments = (await loadIdeaRows(db, "attachment", ideaId))
    .filter((attachment) => isIdeaImage(attachment) && canResize(attachment.mimeType))
    .slice(0, MAX_AI_IMAGES);
  const images = await Promise.all(
    attachments.map(async (attachment) => {
      const blob = await loadAttachmentBlob(db, attachment);
      if (!blob) return null;
      const resized = await resizeImage(blob, AI_IMAGE_MAX_DIMENSION);
      return {
        mimeType: resized.type,
        base64: new Uint8Array(await resized.arrayBuffer()).toBase64(),
      };
    }),
  );
  return images.filter((image) => image !== null);
};
