import { hashBytes } from "@/lib/hash";
import { chooseFileToStore } from "./attach-dialog";
import { isImage, readImageSize, type ImageSize } from "./image-tools";

/** An image that is ready to be stored, with facts about the file that the user picked. */
export interface PreparedImage {
  readonly file: File;
  readonly size: ImageSize;
  readonly sha256: string;
  readonly originalByteSize: number;
  readonly originalSha256: string;
}

export type PrepareOutcome =
  | { readonly kind: "ready"; readonly image: PreparedImage }
  | { readonly kind: "duplicate" }
  | { readonly kind: "cancelled" }
  | { readonly kind: "rejected"; readonly reason: string };

const BROWSER_FORMATS = new Set([
  "image/apng",
  "image/avif",
  "image/bmp",
  "image/gif",
  "image/jpeg",
  "image/png",
  "image/svg+xml",
  "image/webp",
]);

export const NOT_AN_IMAGE = "Tai ne vaizdo failas";

/** Tells why the browser could not draw a file that calls itself an image. */
export const undrawableReason = (mimeType: string): string =>
  BROWSER_FORMATS.has(mimeType)
    ? "Failas sugadintas arba tuščias"
    : "Naršyklė nerodo šio formato vaizdų";

const hashFile = async (file: File): Promise<string> =>
  hashBytes(new Uint8Array(await file.arrayBuffer()));

/** Checks a picked file and makes the copy to store. It asks the user about a large file. */
export const prepareImage = async (
  file: File,
  usedHashes: ReadonlySet<string>,
): Promise<PrepareOutcome> => {
  if (!isImage({ mimeType: file.type })) return { kind: "rejected", reason: NOT_AN_IMAGE };
  const originalSize = await readImageSize(file);
  if (!originalSize) return { kind: "rejected", reason: undrawableReason(file.type) };
  const originalSha256 = await hashFile(file);
  if (usedHashes.has(originalSha256)) return { kind: "duplicate" };

  const stored = await chooseFileToStore(file, originalSize);
  if (!stored) return { kind: "cancelled" };
  const original = { originalByteSize: file.size, originalSha256 };
  if (stored === file) {
    const image = { file, size: originalSize, sha256: originalSha256, ...original };
    return { kind: "ready", image };
  }
  const [size, sha256] = await Promise.all([readImageSize(stored), hashFile(stored)]);
  if (usedHashes.has(sha256)) return { kind: "duplicate" };
  return {
    kind: "ready",
    image: { file: stored, size: size ?? originalSize, sha256, ...original },
  };
};
