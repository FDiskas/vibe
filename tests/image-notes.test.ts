import { describe, expect, test } from "bun:test";
import type { Attachment } from "@/db/rows";
import type { IdeaId } from "@/db/schema";
import { imageKey, needsImageNotes, storeHint } from "@/features/routing/context";
import { asId } from "./builders";
import { withFakeProvider } from "./fake-provider";
import { createMemoryDb } from "./memory-db";

const IDEA_ID = asId<IdeaId>("idea-1");
const NO_FACTS = "";

const buildImage = (changes: Partial<Attachment> = {}): Partial<Attachment> => ({
  id: asId("image-1"),
  ideaId: IDEA_ID,
  createdAt: "2026-01-01T10:00:00.000Z",
  ownerKind: "description",
  attachedToId: IDEA_ID,
  fileName: "eskizas.png",
  mimeType: "image/png",
  byteSize: 10 as Attachment["byteSize"],
  sha256: "first",
  ...changes,
});

/** The notes live in the caches of the page, so each check gets empty ones. */
const withCaches = async <Result>(run: () => Promise<Result>): Promise<Result> => {
  const { result } = await withFakeProvider([{}], run);
  if (result.status === "rejected") throw result.reason;
  return result.value;
};

const needsNotes = (images: ReadonlyArray<Partial<Attachment>>): Promise<boolean> =>
  withCaches(() => needsImageNotes(createMemoryDb({ attachment: images }).db, IDEA_ID));

describe("the notes about images", () => {
  test("are needed for a new image of the description", async () => {
    expect(await needsNotes([buildImage()])).toBeTrue();
  });

  test.each([
    ["no image", []],
    ["only an image of a comment", [buildImage({ ownerKind: "comment" })]],
    ["only a file that no model can read", [buildImage({ mimeType: "image/svg+xml" })]],
  ])("are not needed with %s", async (_, images) => {
    expect(await needsNotes(images)).toBeFalse();
  });

  test("are made once for the same images, also when they hold no facts", async () => {
    const isNeededAgain = await withCaches(async () => {
      const { db } = createMemoryDb({ attachment: [buildImage()] });
      await storeHint("image-description", await imageKey(db, IDEA_ID), NO_FACTS);
      return needsImageNotes(db, IDEA_ID);
    });
    expect(isNeededAgain).toBeFalse();
  });

  test("are needed again after another image comes", async () => {
    const isNeededAgain = await withCaches(async () => {
      const { db } = createMemoryDb({ attachment: [buildImage()] });
      await storeHint("image-description", await imageKey(db, IDEA_ID), NO_FACTS);
      db.insert("attachment", buildImage({ sha256: "second" }) as never);
      return needsImageNotes(db, IDEA_ID);
    });
    expect(isNeededAgain).toBeTrue();
  });
});
