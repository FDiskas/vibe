import { describe, expect, test } from "bun:test";
import { contentIdOf, findUnusedHashes } from "@/features/attachments/attachment-store";
import {
  AttachmentDamagedError,
  countChunks,
  joinChunks,
  splitIntoChunks,
} from "@/features/attachments/chunks";
import { fitWithin } from "@/features/attachments/image-tools";
import { hashBytes } from "@/lib/hash";
import { ATTACHMENT_CHUNK_BYTES } from "@/shared/limits";
import { asId } from "./builders";

const MAX_CHUNK_CHARS = 256 * 1024;
const createBytes = (length: number) => Uint8Array.from({ length }, (_, index) => index % 251);
const describeFile = async (bytes: Uint8Array<ArrayBuffer>) => ({
  byteSize: bytes.length,
  sha256: await hashBytes(bytes),
});

describe("chunks", () => {
  test.each([
    0,
    1,
    ATTACHMENT_CHUNK_BYTES,
    ATTACHMENT_CHUNK_BYTES + 1,
    ATTACHMENT_CHUNK_BYTES * 2 + 7,
  ])("a file of %i bytes survives splitting and joining", async (length) => {
    const bytes = createBytes(length);
    const chunks = splitIntoChunks(bytes);
    expect(chunks).toHaveLength(countChunks(length));
    expect(chunks.every(({ dataBase64 }) => dataBase64.length <= MAX_CHUNK_CHARS)).toBe(true);
    expect(await joinChunks(chunks.toReversed(), await describeFile(bytes))).toEqual(bytes);
  });

  test("a file with a missing chunk is not ready", async () => {
    const bytes = createBytes(ATTACHMENT_CHUNK_BYTES + 1);
    expect(await joinChunks(splitIntoChunks(bytes).slice(1), await describeFile(bytes))).toBeNull();
  });

  test("changed content is rejected", async () => {
    const bytes = createBytes(10);
    const damaged = splitIntoChunks(createBytes(10).fill(9));
    expect(joinChunks(damaged, await describeFile(bytes))).rejects.toBeInstanceOf(
      AttachmentDamagedError,
    );
  });
});

describe("deduplication", () => {
  test("equal content gets one id", async () => {
    expect(contentIdOf(await hashBytes(createBytes(5)))).toBe(
      contentIdOf(await hashBytes(createBytes(5))),
    );
    expect(contentIdOf(await hashBytes(createBytes(5)))).not.toBe(
      contentIdOf(await hashBytes(createBytes(6))),
    );
  });

  test("shared content stays while another attachment uses it", () => {
    const first = { id: asId<never>("a"), sha256: "same" };
    const second = { id: asId<never>("b"), sha256: "same" };
    expect(findUnusedHashes([first], [first, second])).toEqual([]);
    expect(findUnusedHashes([first, second], [first, second])).toEqual(["same"]);
  });
});

test("an image shrinks to the limit and never grows", () => {
  expect(fitWithin({ width: 4000, height: 1000 }, 2000)).toEqual({
    width: 2000,
    height: 500,
  });
  expect(fitWithin({ width: 100, height: 50 }, 2000)).toEqual({
    width: 100,
    height: 50,
  });
});
