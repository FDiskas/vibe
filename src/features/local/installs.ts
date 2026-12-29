import { useSyncExternalStore } from "react";
import { modelCache, type LocalModel } from "./local-model";
import { measureModel } from "./stored-bytes";
import { removeWebllmFiles } from "./webllm-files";

const MARKER = "/local-model-ready";
const CACHE_PREFIX = modelCache("");

/** The size in bytes of each model on this device. A model whose download did not end has 0. */
export type Installs = ReadonlyMap<string, number>;

/** The bytes that an unfinished download left on this device. */
let partials: ReadonlyMap<string, number> = new Map();

/** Null until the browser answers. */
let installs: Installs | null = null;
const listeners = new Set<() => void>();

const publish = (next: Installs): void => {
  installs = next;
  for (const listener of listeners) listener();
};

const hasCaches = (): boolean => typeof caches !== "undefined";

export const installedBytes = async (id: string): Promise<number> => {
  if (!hasCaches()) return 0;
  const response = await caches.match(MARKER, { cacheName: modelCache(id) });
  return response ? Number(await response.text()) : 0;
};

export const refreshInstalls = async (): Promise<Installs> => {
  const names = hasCaches() ? await caches.keys() : [];
  const ids = names
    .filter((name) => name.startsWith(CACHE_PREFIX))
    .map((name) => name.slice(CACHE_PREFIX.length));
  const found = new Map(
    await Promise.all(ids.map(async (id) => [id, await installedBytes(id)] as const)),
  );
  const unfinished = [...found].filter(([, bytes]) => bytes === 0);
  partials = new Map(
    await Promise.all(unfinished.map(async ([id]) => [id, await measureModel(id)] as const)),
  );
  publish(found);
  return found;
};

const subscribe = (listener: () => void): (() => void) => {
  listeners.add(listener);
  // The first reader loads the list. Later changes of this tab publish it again.
  if (!installs) refreshInstalls().catch(() => publish(new Map()));
  return () => listeners.delete(listener);
};

export const useInstalls = (): Installs | null => useSyncExternalStore(subscribe, () => installs);

export const partialBytes = (id: string): number => partials.get(id) ?? 0;

export const usePartialBytes = (id: string): number =>
  useSyncExternalStore(subscribe, () => partialBytes(id));

/** An own cache also for a runtime that keeps its files elsewhere, so a broken download shows. */
export const markStarted = async (id: string): Promise<void> => {
  await caches.open(modelCache(id));
  await refreshInstalls();
};

export const markInstalled = async (id: string, bytes: number): Promise<void> => {
  const cache = await caches.open(modelCache(id));
  await cache.put(MARKER, new Response(String(bytes)));
  await refreshInstalls();
};

export const removeModel = async ({
  id,
  runtime,
}: Pick<LocalModel, "id" | "runtime">): Promise<void> => {
  await caches.delete(modelCache(id));
  if (runtime === "webllm") await removeWebllmFiles(id);
  await refreshInstalls();
};
