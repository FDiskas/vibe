import type { AttachmentId } from "@/db/schema";
import { createValueStore } from "@/lib/value-store";
import { hashesOf } from "./content-hashes";
import type { PreparedImage, PrepareOutcome } from "./prepare-image";

interface PickedFile {
  /** Grows with each file, so it is also the place of the image in the strip. */
  readonly id: number;
  readonly file: File;
}

export type TrayImage = PickedFile &
  (
    | { readonly state: "loading" }
    | { readonly state: "failed"; readonly reason: string }
    | {
        readonly state: "ready";
        readonly image: PreparedImage;
        /** Null while the image waits for its idea or comment. */
        readonly storedAs: AttachmentId | null;
      }
  );

/** Where a tray puts each image as soon as it is ready. */
export interface TrayDestination {
  readonly loadHashes: () => Promise<ReadonlyArray<string>>;
  readonly store: (image: PreparedImage) => Promise<AttachmentId>;
  readonly discard: (id: AttachmentId) => Promise<void>;
}

interface ImageTrayOptions {
  readonly prepare: (file: File, usedHashes: ReadonlySet<string>) => Promise<PrepareOutcome>;
  readonly reportDuplicates: (fileNames: ReadonlyArray<string>) => void;
  /** Without it the tray keeps the images until the caller takes them. */
  readonly destination?: TrayDestination;
}

export const readyImages = (images: ReadonlyArray<TrayImage>): PreparedImage[] =>
  images.flatMap((entry) => (entry.state === "ready" ? [entry.image] : []));

const failureOf = (error: unknown): string =>
  `Nepavyko pridėti: ${error instanceof Error ? error.message : String(error)}`;

/** Holds the picked images of one editor. Files are prepared one after another, in their order. */
export const createImageTray = ({ prepare, reportDuplicates, destination }: ImageTrayOptions) => {
  const { read, write, subscribe } = createValueStore<ReadonlyArray<TrayImage>>([]);
  let nextId = 0;
  let queue = Promise.resolve();

  const isLoading = (id: number): boolean =>
    read().some((entry) => entry.id === id && entry.state === "loading");
  const drop = (id: number): void => write(read().filter((entry) => entry.id !== id));
  const insert = (entries: ReadonlyArray<TrayImage>): void =>
    write([...read(), ...entries].toSorted((a, b) => a.id - b.id));
  const settle = (settled: TrayImage): void =>
    write(read().map((entry) => (entry.id === settled.id ? settled : entry)));

  const loadUsedHashes = async (): Promise<ReadonlySet<string>> => {
    const stored = (await destination?.loadHashes()) ?? [];
    return new Set([...stored, ...readyImages(read()).flatMap(hashesOf)]);
  };

  const keep = async ({ id, file }: PickedFile, image: PreparedImage): Promise<void> => {
    const storedAs = destination ? await destination.store(image) : null;
    if (isLoading(id)) settle({ id, file, state: "ready", image, storedAs });
    // The user removed the image while it was on its way to the database.
    else if (storedAs) await destination?.discard(storedAs);
  };

  /** Returns the outcome, or null when the user removed the image before its turn or its end. */
  const process = async (picked: PickedFile): Promise<PrepareOutcome["kind"] | null> => {
    const { id, file } = picked;
    if (!isLoading(id)) return null;
    try {
      const outcome = await prepare(file, await loadUsedHashes());
      if (!isLoading(id)) return null;
      if (outcome.kind === "ready") await keep(picked, outcome.image);
      else if (outcome.kind === "rejected")
        settle({ id, file, state: "failed", reason: outcome.reason });
      else drop(id);
      return outcome.kind;
    } catch (error) {
      settle({ id, file, state: "failed", reason: failureOf(error) });
      return "rejected";
    }
  };

  const processAll = async (picked: ReadonlyArray<PickedFile>): Promise<void> => {
    const duplicates: string[] = [];
    for (const entry of picked) {
      if ((await process(entry)) === "duplicate") duplicates.push(entry.file.name);
    }
    if (duplicates.length > 0) reportDuplicates(duplicates);
  };

  const enqueue = (picked: ReadonlyArray<PickedFile>): Promise<void> => {
    insert(picked.map(({ id, file }) => ({ id, file, state: "loading" })));
    queue = queue.then(() => processAll(picked));
    return queue;
  };

  const restore = async (removed: TrayImage): Promise<void> => {
    if (read().some(({ id }) => id === removed.id)) return;
    const isKept = removed.state === "ready" && removed.storedAs === null;
    if (!isKept) return enqueue([removed]);
    const used = await loadUsedHashes();
    if (hashesOf(removed.image).some((hash) => used.has(hash)))
      reportDuplicates([removed.file.name]);
    else insert([removed]);
  };

  return {
    read,
    subscribe,
    /** Resolves when every file has its preview or its error. */
    add: (files: ReadonlyArray<File>): Promise<void> =>
      enqueue(
        files.map((file) => {
          nextId += 1;
          return { id: nextId, file };
        }),
      ),
    /** Returns the undo, which puts the image back in its place. */
    remove: (removed: TrayImage): (() => Promise<void>) => {
      drop(removed.id);
      if (removed.state === "ready" && removed.storedAs)
        void destination?.discard(removed.storedAs);
      return () => restore(removed);
    },
    clear: (): void => write([]),
    /** Lets go of images that the caller now shows from the database. */
    release: (storedIds: ReadonlySet<string>): void => {
      const rest = read().filter(
        (entry) => !(entry.state === "ready" && entry.storedAs && storedIds.has(entry.storedAs)),
      );
      if (rest.length < read().length) write(rest);
    },
  };
};

export type ImageTray = ReturnType<typeof createImageTray>;
