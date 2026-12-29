import { describe, expect, test } from "bun:test";
import { createIdFromString } from "@evolu/common";
import { contentIdOf, findUnusedHashes } from "@/features/attachments/attachment-store";
import { hashesOf } from "@/features/attachments/content-hashes";
import { undrawableReason } from "@/features/attachments/prepare-image";
import { toImportValues } from "@/features/backup/backup";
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

  test("a reduced image also answers to the hash of its original", () => {
    expect(hashesOf({ sha256: "small", originalSha256: "big" })).toEqual(["small", "big"]);
    expect(hashesOf({ sha256: "same", originalSha256: null })).toEqual(["same"]);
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

test("a broken file and an unknown format get different reasons", () => {
  expect(undrawableReason("image/png")).toContain("sugadintas");
  expect(undrawableReason("image/heic")).toContain("formato");
});

test("a backup from before the original size was stored still imports", () => {
  const id = createIdFromString<"Attachment">("old");
  const values = toImportValues("attachment", {
    id,
    createdAt: "2026-01-01T10:00:00.000Z",
    ideaId: createIdFromString<"Idea">("idea"),
    ownerKind: "description",
    attachedToId: "idea",
    fileName: "a.png",
    mimeType: "image/png",
    byteSize: 10,
    sha256: "hash",
  });
  expect(values).toMatchObject({ id, originalByteSize: null, originalSha256: null });
});
