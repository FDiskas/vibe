import { hashBytes } from "@/lib/hash";
import { ATTACHMENT_CHUNK_BYTES } from "@/shared/limits";

export interface FileChunk {
  readonly index: number;
  readonly dataBase64: string;
}

export const countChunks = (byteSize: number): number =>
  Math.max(1, Math.ceil(byteSize / ATTACHMENT_CHUNK_BYTES));

export const splitIntoChunks = (bytes: Uint8Array): FileChunk[] =>
  Array.from({ length: countChunks(bytes.length) }, (_, index) => ({
    index,
    dataBase64: bytes
      .subarray(index * ATTACHMENT_CHUNK_BYTES, (index + 1) * ATTACHMENT_CHUNK_BYTES)
      .toBase64(),
  }));

export class AttachmentDamagedError extends Error {
  override readonly name = "AttachmentDamagedError";
}

export interface ExpectedFile {
  readonly byteSize: number;
  readonly sha256: string;
}

/** Returns null while chunks are still on their way, and throws when the content is not the original. */
export const joinChunks = async (
  chunks: ReadonlyArray<FileChunk>,
  { byteSize, sha256 }: ExpectedFile,
): Promise<Uint8Array<ArrayBuffer> | null> => {
  const byIndex = new Map(chunks.map(({ index, dataBase64 }) => [index, dataBase64]));
  const bytes = new Uint8Array(byteSize);
  let offset = 0;
  for (let index = 0; index < countChunks(byteSize); index += 1) {
    const data = byIndex.get(index);
    if (data === undefined) return null;
    const part = Uint8Array.fromBase64(data);
    if (offset + part.length > byteSize) throw new AttachmentDamagedError("The file is too long.");
    bytes.set(part, offset);
    offset += part.length;
  }
  if (offset !== byteSize || (await hashBytes(bytes)) !== sha256) {
    throw new AttachmentDamagedError("The SHA-256 of the file does not match.");
  }
  return bytes;
};
