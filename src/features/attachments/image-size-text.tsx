import { formatBytes } from "@/lib/format";

interface ImageSizeTextProps {
  readonly byteSize: number;
  /** Null when the file is stored as it was. */
  readonly originalByteSize: number | null;
}

/** The size that is stored, and the size of the original when a smaller copy replaced it. */
export const ImageSizeText = ({ byteSize, originalByteSize }: ImageSizeTextProps) => (
  <>
    <span className="whitespace-nowrap">{formatBytes(byteSize)}</span>
    {originalByteSize !== null && originalByteSize !== byteSize && (
      <>
        {" "}
        <span className="whitespace-nowrap">(buvo {formatBytes(originalByteSize)})</span>
      </>
    )}
  </>
);
