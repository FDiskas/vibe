import { useSyncExternalStore } from "react";
import { confirm } from "@/lib/confirm";
import { formatBytes } from "@/lib/format";
import { notifyError, notifySuccess } from "@/lib/notify";
import { guardAgainstCrash } from "./crash-guard";
import { readStorageRoom } from "./device-info";
import { installedBytes, markInstalled, markStarted, removeModel } from "./installs";
import type { LocalModel } from "./local-model";
import { handleModelFailure, recoverWithLock } from "./model-failure";
import { fitOf } from "./model-fit";
import { markWorking } from "./model-health";
import { isModelFailure, runWorker, withLocalModelLock } from "./runtime";
import { detectDevice } from "./use-device";

export interface ModelDownload {
  readonly loadedBytes: number;
  /** After the last file the model loads once, so a problem shows before the first job. */
  readonly isChecking: boolean;
  readonly cancel: () => void;
}

interface Running extends ModelDownload {
  readonly model: LocalModel;
  readonly isReady: Promise<boolean>;
}

const running = new Map<string, Running>();
const listeners = new Set<() => void>();
let models: ReadonlyArray<LocalModel> = [];
const publish = (): void => {
  for (const listener of listeners) listener();
};
const subscribe = (listener: () => void): (() => void) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};

const update = (id: string, change: Partial<ModelDownload>): void => {
  const current = running.get(id);
  if (current) running.set(id, { ...current, ...change });
  publish();
};

export const useDownload = (id: string): ModelDownload | null =>
  useSyncExternalStore(subscribe, () => running.get(id) ?? null);

/** The list changes only when a download starts or ends, not with each byte. */
const publishModels = (): void => {
  models = [...running.values()].map(({ model }) => model);
  publish();
};

export const useRunningDownloads = (): ReadonlyArray<LocalModel> =>
  useSyncExternalStore(subscribe, () => models);

const describeProblem = (error: unknown): string =>
  error instanceof Error ? error.message : String(error);

const fetchFiles = async (model: LocalModel, signal: AbortSignal): Promise<boolean> => {
  try {
    await markStarted(model.id);
    const bytes = await runWorker(
      { task: "download", model },
      { signal, onProgress: (loadedBytes) => update(model.id, { loadedBytes }) },
    );
    await markInstalled(model.id, Number(bytes));
    return true;
  } catch (error) {
    if (signal.aborted) await removeModel(model);
    // The finished files stay, so the next attempt continues after them.
    else
      notifyError(`Nepavyko atsisiųsti modelio „${model.name}“`, {
        description: describeProblem(error),
      });
    return false;
  }
};

const tryToLoad = async (model: LocalModel, signal: AbortSignal): Promise<boolean> => {
  try {
    await withLocalModelLock(signal, async () => {
      await recoverWithLock();
      await guardAgainstCrash(model.id, () => runWorker({ task: "load", model }, { signal }));
    });
    markWorking(model.id);
    notifySuccess(`Modelis „${model.name}“ paruoštas`);
    return true;
  } catch (error) {
    if (signal.aborted) return false;
    if (isModelFailure(error)) await handleModelFailure(model, error.message);
    else
      notifyError(`Nepavyko patikrinti „${model.name}“`, { description: describeProblem(error) });
    return false;
  }
};

const run = async (model: LocalModel, signal: AbortSignal): Promise<boolean> => {
  try {
    if (!(await fetchFiles(model, signal))) return false;
    update(model.id, { isChecking: true });
    return await tryToLoad(model, signal);
  } finally {
    running.delete(model.id);
    publishModels();
  }
};

/** Downloads a model after the user agreed. Resolves with true when it can answer. */
export const downloadModel = (model: LocalModel): Promise<boolean> => {
  const current = running.get(model.id);
  if (current) return current.isReady;
  const abort = new AbortController();
  const isReady = run(model, abort.signal);
  running.set(model.id, {
    model,
    loadedBytes: 0,
    isChecking: false,
    cancel: () => abort.abort(new Error("The user stopped the download.")),
    isReady,
  });
  publishModels();
  return isReady;
};

/** The only question about a model. It names the size and the risk once, and then the app obeys. */
const askConsent = async (model: LocalModel): Promise<boolean> => {
  const [device, room] = await Promise.all([detectDevice(), readStorageRoom()]);
  const { reason } = fitOf(model, device);
  const isTight = room !== null && room.freeBytes < model.downloadBytes;
  return confirm({
    title: `Atsisiųsti „${model.name}“?`,
    description: [
      `Bus atsisiųsta apie ${formatBytes(model.downloadBytes)} iš „Hugging Face“. Failai liks tik šioje naršyklėje.`,
      reason,
      isTight && `Naršyklė rodo tik ${formatBytes(room.freeBytes)} laisvos vietos.`,
    ]
      .filter(Boolean)
      .join(" "),
    actionLabel: "Sutinku atsisiųsti",
  });
};

/** Asks before the first download of a model. Resolves with true when the model can answer. */
export const ensureDownloaded = async (model: LocalModel): Promise<boolean> => {
  const current = running.get(model.id);
  if (current) return current.isReady;
  if (await installedBytes(model.id)) return true;
  return (await askConsent(model)) && downloadModel(model);
};
