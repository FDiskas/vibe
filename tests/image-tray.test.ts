import { describe, expect, test } from "bun:test";
import type { AttachmentId } from "@/db/schema";
import {
  createImageTray,
  readyImages,
  type TrayDestination,
} from "@/features/attachments/image-tray";
import type { PrepareOutcome } from "@/features/attachments/prepare-image";
import { asId } from "./builders";

const fileOf = (name: string, content = name): File =>
  new File([content], name, { type: "image/png" });

/** The text of a test file stands for its hash. "bad" cannot be drawn and "stop" is cancelled. */
const prepare = async (file: File, used: ReadonlySet<string>): Promise<PrepareOutcome> => {
  const sha256 = await file.text();
  if (sha256 === "bad") return { kind: "rejected", reason: "Sugadintas" };
  if (sha256 === "stop") return { kind: "cancelled" };
  if (used.has(sha256)) return { kind: "duplicate" };
  const size = { width: 1, height: 1 };
  const original = { originalByteSize: file.size, originalSha256: sha256 };
  return { kind: "ready", image: { file, size, sha256, ...original } };
};

const createTray = (destination?: TrayDestination) => {
  const reported: string[][] = [];
  const tray = createImageTray({
    prepare,
    reportDuplicates: (names) => reported.push([...names]),
    ...(destination && { destination }),
  });
  const names = () => tray.read().map(({ file }) => file.name);
  const states = () => tray.read().map(({ state }) => state);
  return { tray, reported, names, states };
};

const createDatabase = () => {
  const stored = new Map<AttachmentId, string>();
  const destination: TrayDestination = {
    loadHashes: async () => [...stored.values()],
    store: async ({ sha256 }) => {
      const id = asId<AttachmentId>(`stored-${sha256}`);
      stored.set(id, sha256);
      return id;
    },
    discard: async (id) => void stored.delete(id),
  };
  return { stored, destination };
};

describe("a tray for something that is not saved yet", () => {
  test("shows each file as loading at once and keeps the order", async () => {
    const { tray, names, states } = createTray();
    const added = tray.add([fileOf("a"), fileOf("b")]);
    expect(states()).toEqual(["loading", "loading"]);
    await Promise.all([added, tray.add([fileOf("c")])]);
    expect(names()).toEqual(["a", "b", "c"]);
    expect(states()).toEqual(["ready", "ready", "ready"]);
  });

  test("removes only the chosen image, and undo returns it to its place", async () => {
    const { tray, names } = createTray();
    await tray.add([fileOf("a"), fileOf("b"), fileOf("c")]);
    const undo = tray.remove(tray.read()[1]!);
    expect(names()).toEqual(["a", "c"]);
    await undo();
    expect(names()).toEqual(["a", "b", "c"]);
  });

  test("reports equal content once and adds no copy, also inside one selection", async () => {
    const { tray, names, reported } = createTray();
    await tray.add([fileOf("a", "same"), fileOf("b", "same"), fileOf("c", "same")]);
    expect(names()).toEqual(["a"]);
    expect(reported).toEqual([["b", "c"]]);
  });

  test("keeps the reason of a bad file and prepares the others", async () => {
    const { tray, states } = createTray();
    await tray.add([fileOf("a"), fileOf("b", "bad"), fileOf("c")]);
    expect(states()).toEqual(["ready", "failed", "ready"]);
    expect(tray.read()[1]).toMatchObject({ reason: "Sugadintas" });
    expect(readyImages(tray.read()).map(({ file }) => file.name)).toEqual(["a", "c"]);
  });

  test("turns an unexpected error into a failed image", async () => {
    const tray = createImageTray({
      prepare: () => Promise.reject(new Error("no memory")),
      reportDuplicates: () => {},
    });
    await tray.add([fileOf("a")]);
    expect(tray.read()[0]).toMatchObject({
      state: "failed",
      reason: "Nepavyko pridėti: no memory",
    });
  });

  test("drops a file when the user cancels the size question", async () => {
    const { tray, names } = createTray();
    await tray.add([fileOf("a", "stop")]);
    expect(names()).toEqual([]);
  });

  test("undo adds no copy when the same image came back in the meantime", async () => {
    const { tray, names, reported } = createTray();
    await tray.add([fileOf("a", "same")]);
    const undo = tray.remove(tray.read()[0]!);
    await tray.add([fileOf("b", "same")]);
    await undo();
    expect(names()).toEqual(["b"]);
    expect(reported).toEqual([["a"]]);
  });

  test("an image that was removed while loading stays away, and undo prepares it again", async () => {
    const { tray, names, states } = createTray();
    const added = tray.add([fileOf("a")]);
    const undo = tray.remove(tray.read()[0]!);
    await added;
    expect(names()).toEqual([]);
    await undo();
    expect(states()).toEqual(["ready"]);
  });

  test("a cleared tray ignores files that were still loading", async () => {
    const { tray, names } = createTray();
    const added = tray.add([fileOf("a")]);
    tray.clear();
    await added;
    expect(names()).toEqual([]);
  });
});

describe("a tray that stores at once", () => {
  test("stores each image and refuses one that the database has", async () => {
    const { stored, destination } = createDatabase();
    stored.set(asId("old"), "old");
    const { tray, reported } = createTray(destination);
    await tray.add([fileOf("a"), fileOf("copy", "old")]);
    expect([...stored.values()]).toEqual(["old", "a"]);
    expect(reported).toEqual([["copy"]]);
  });

  test("lets go of an image only when its row shows", async () => {
    const { destination } = createDatabase();
    const { tray, names } = createTray(destination);
    await tray.add([fileOf("a"), fileOf("b")]);
    tray.release(new Set(["stored-a"]));
    expect(names()).toEqual(["b"]);
  });

  test("removes an image that was still on its way to the database", async () => {
    const { stored, destination } = createDatabase();
    const { promise: isStoring, resolve: startStoring } = Promise.withResolvers<void>();
    const { promise: isRemoved, resolve: finishStoring } = Promise.withResolvers<void>();
    const { tray } = createTray({
      ...destination,
      store: async (image) => {
        startStoring();
        await isRemoved;
        return destination.store(image);
      },
    });
    const added = tray.add([fileOf("a")]);
    await isStoring;
    tray.remove(tray.read()[0]!);
    finishStoring();
    await added;
    expect(stored.size).toBe(0);
  });

  test("undo stores the image again", async () => {
    const { stored, destination } = createDatabase();
    const { tray } = createTray(destination);
    await tray.add([fileOf("a")]);
    const undo = tray.remove(tray.read()[0]!);
    expect(stored.size).toBe(0);
    await undo();
    expect([...stored.values()]).toEqual(["a"]);
  });
});
