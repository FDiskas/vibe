import { confirm } from "@/lib/confirm";
import { formatBytes } from "@/lib/format";
import { notifyInfo, notifySuccess } from "@/lib/notify";
import { guardAgainstCrash } from "./crash-guard";
import { readStorageRoom } from "./device-info";
import { downloadFiles, isConnectionFailure } from "./download-files";
import { unlessDownloading, withDownloadTurn } from "./download-lock";
import { CLOSED_APP, forgetNote, readNote, writeNote } from "./download-notes";
import { announce, dropDownload, putDownload, updateDownload } from "./download-store";
import {
  installedBytes,
  markInstalled,
  markStarted,
  partialBytes,
  refreshInstalls,
  removeModel,
} from "./installs";
import type { LocalModel } from "./local-model";
import { readChosenId, switchTo } from "./model-choice";
import { markFailedAndSwitch, recoverWithLock, returnToInstalled } from "./model-failure";
import { fitOf } from "./model-fit";
import { markWorking } from "./model-health";
import { isModelFailure, runWorker, withLocalModelLock, WorkerError } from "./runtime";
import { createTransferMeter } from "./transfer-meter";
import { detectDevice } from "./use-device";

/** Two updates a second are enough to see the progress, and the numbers stay readable. */
const REFRESH_MS = 500;
const CONFIRMATION_MS = 8000;

/** The downloads of this tab. Each resolves with true when the model can answer. */
const running = new Map<string, Promise<boolean>>();

const describeProblem = (error: unknown): string => {
  const detail = error instanceof Error ? error.message : String(error);
  if (isConnectionFailure(error)) return "Ryšys nutrūko, ir keli bandymai iš naujo nepavyko.";
  if (isModelFailure(error)) return `Modelis šiame įrenginyje nepasileido: ${detail}`;
  if (error instanceof WorkerError && error.stage === "storage")
    return "Naršyklėje neužteko vietos modelio failams.";
  return `Modelio paruošti nepavyko: ${detail}`;
};

const storeFiles = async (model: LocalModel, signal: AbortSignal): Promise<void> => {
  // Another tab can finish the same model while this one waits for its turn.
  if (await installedBytes(model.id)) return void (await refreshInstalls());
  await markStarted(model.id);
  const meter = createTransferMeter(partialBytes(model.id));
  const publish = (): void => updateDownload(model.id, meter.read());
  updateDownload(model.id, { phase: "downloading", ...meter.read() });
  const timer = setInterval(publish, REFRESH_MS);
  try {
    const bytes = await downloadFiles(model, {
      signal,
      onProgress: meter.record,
      onPhase: (phase) => {
        if (phase !== "downloading") meter.restart();
        updateDownload(model.id, { phase });
      },
    });
    await markInstalled(model.id, bytes);
  } finally {
    clearInterval(timer);
  }
};

/** After the last file the model loads once, so a problem shows before the first job. */
const checkModel = async (model: LocalModel, signal: AbortSignal): Promise<void> => {
  updateDownload(model.id, { phase: "checking" });
  await withLocalModelLock(signal, async () => {
    await recoverWithLock();
    await guardAgainstCrash(model.id, () => runWorker({ task: "load", model }, { signal }));
  });
  markWorking(model.id);
};

/** The installed model that took over after an earlier attempt failed. */
const readReplacement = (id: string): string | null => readNote(id)?.replacedBy ?? null;

const finish = (model: LocalModel): void => {
  const replacedBy = readReplacement(model.id);
  if (replacedBy && readChosenId() === replacedBy) switchTo(model);
  forgetNote(model.id);
  updateDownload(model.id, { phase: "finished" });
  announce(`Modelis „${model.name}“ paruoštas naudoti.`);
  setTimeout(() => {
    if (!running.has(model.id)) dropDownload(model.id);
  }, CONFIRMATION_MS);
};

/** True when the stopped download left something to continue or to delete. */
const keepStoredBytes = async (model: LocalModel): Promise<boolean> => {
  const installs = await refreshInstalls();
  if (installs.get(model.id)) return false;
  if (partialBytes(model.id) > 0) return true;
  await removeModel(model);
  return false;
};

const stopByUser = async (model: LocalModel): Promise<void> => {
  const message = "Atsisiuntimas atšauktas.";
  const replacedBy = readReplacement(model.id);
  if (await keepStoredBytes(model))
    writeNote(model.id, { reason: "cancelled", message, replacedBy });
  else forgetNote(model.id);
  dropDownload(model.id);
  announce(message);
};

const stopByProblem = async (model: LocalModel, error: unknown): Promise<void> => {
  await keepStoredBytes(model);
  const next = isModelFailure(error)
    ? await markFailedAndSwitch(model, error.message)
    : await returnToInstalled(model);
  const message = describeProblem(error);
  writeNote(model.id, {
    reason: isConnectionFailure(error) ? "interrupted" : "failed",
    message,
    replacedBy: next?.id ?? readReplacement(model.id),
  });
  updateDownload(model.id, { phase: "stopped" });
  announce(`„${model.name}“: ${message}`);
};

const run = async (model: LocalModel, signal: AbortSignal): Promise<boolean> => {
  const replacedBy = readReplacement(model.id);
  writeNote(model.id, { reason: "closed", message: CLOSED_APP, replacedBy });
  announce(`Pradėtas modelio „${model.name}“ atsisiuntimas.`);
  try {
    await withDownloadTurn(model.id, signal, () => storeFiles(model, signal));
    await checkModel(model, signal);
    finish(model);
    return true;
  } catch (error) {
    await (signal.aborted ? stopByUser(model) : stopByProblem(model, error));
    return false;
  }
};

/** Downloads or continues a model after the user agreed. True when it can answer. */
export const downloadModel = (model: LocalModel): Promise<boolean> => {
  const current = running.get(model.id);
  if (current) return current;
  const abort = new AbortController();
  putDownload({
    model,
    phase: "queued",
    loadedBytes: partialBytes(model.id),
    bytesPerSecond: null,
    cancel: () => abort.abort(new Error("The user stopped the download.")),
  });
  const isReady = run(model, abort.signal).finally(() => running.delete(model.id));
  running.set(model.id, isReady);
  return isReady;
};

/** The only question about a model. It names the size and the risk once, and then the app obeys. */
const askConsent = async (model: LocalModel): Promise<boolean> => {
  const [device, room] = await Promise.all([detectDevice(), readStorageRoom(), refreshInstalls()]);
  const { reason } = fitOf(model, device);
  const missingBytes = Math.max(0, model.downloadBytes - partialBytes(model.id));
  const isTight = room !== null && room.freeBytes < missingBytes;
  return confirm({
    title: `Atsisiųsti „${model.name}“?`,
    description: [
      `Bus atsisiųsta apie ${formatBytes(missingBytes)} iš „Hugging Face“. Failai liks tik šioje naršyklėje.`,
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
  if (current) return current;
  if (await installedBytes(model.id)) return true;
  return (await askConsent(model)) && downloadModel(model);
};

/** Deletes the files of a model, finished or not, and tells how much room that gives back. */
export const deleteModel = async (model: LocalModel): Promise<void> => {
  const bytes = (await installedBytes(model.id)) || partialBytes(model.id);
  const isDeleted = await unlessDownloading(model.id, async () => {
    await removeModel(model);
    forgetNote(model.id);
  });
  if (!isDeleted)
    return notifyInfo(`„${model.name}“ dabar atsisiunčiamas`, {
      description: "Pirma atšaukite atsisiuntimą tame lange, kuriame jį pradėjote.",
    });
  if (bytes > 0)
    notifySuccess(`Modelis „${model.name}“ pašalintas`, {
      description: `Atlaisvinta ${formatBytes(bytes)}.`,
    });
};
