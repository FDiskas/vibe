export interface ImageSize {
  readonly width: number;
  readonly height: number;
}

const WEBP_QUALITY = 0.86;
/** Browsers draw these, but a canvas copy would lose animation or vector quality. */
const NOT_RESIZABLE = new Set(["image/gif", "image/svg+xml"]);

export const isImage = ({ mimeType }: { readonly mimeType: string }): boolean =>
  mimeType.startsWith("image/");

export const canResize = (mimeType: string): boolean =>
  mimeType.startsWith("image/") && !NOT_RESIZABLE.has(mimeType);

export const fitWithin = ({ width, height }: ImageSize, maxDimension: number): ImageSize => {
  const scale = Math.min(1, maxDimension / Math.max(width, height));
  return {
    width: Math.max(1, Math.round(width * scale)),
    height: Math.max(1, Math.round(height * scale)),
  };
};

/** Returns null for a file that the browser cannot show as an image. */
export const readImageSize = async (blob: Blob): Promise<ImageSize | null> => {
  const url = URL.createObjectURL(blob);
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    return { width: image.naturalWidth, height: image.naturalHeight };
  } catch {
    return null;
  } finally {
    URL.revokeObjectURL(url);
  }
};

export const resizeImage = async (blob: Blob, maxDimension: number): Promise<Blob> => {
  const url = URL.createObjectURL(blob);
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    const size = fitWithin(
      { width: image.naturalWidth, height: image.naturalHeight },
      maxDimension,
    );
    const canvas = document.createElement("canvas");
    Object.assign(canvas, size);
    canvas.getContext("2d")?.drawImage(image, 0, 0, size.width, size.height);
    return await new Promise((resolve, reject) => {
      canvas.toBlob(
        (result) =>
          result ? resolve(result) : reject(new Error("The image could not be resized.")),
        "image/webp",
        WEBP_QUALITY,
      );
    });
  } finally {
    URL.revokeObjectURL(url);
  }
};
