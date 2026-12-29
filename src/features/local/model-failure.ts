import { navigate, settingsPath } from "@/app/router";
import { notifyError } from "@/lib/notify";
import { hasCrashNote, takeCrashedModel } from "./crash-guard";
import { refreshInstalls } from "./installs";
import { findModel } from "./known-models";
import type { LocalModel } from "./local-model";
import { activeModelId, findFallback, readChosenId, switchTo } from "./model-choice";
import { markFailed, readHealth } from "./model-health";
import { LOCAL_MODEL_LOCK } from "./runtime";
import { detectDevice } from "./use-device";

const MAX_ERROR_CHARS = 300;
const CRASH_ERROR =
  "Naršyklės kortelė nustojo veikti, kol modelis dirbo. Tikriausiai pritrūko atminties.";

/** What can replace the active model, or null when another model is active or nothing fits. */
const findReplacement = async (failed: LocalModel) => {
  const device = await detectDevice();
  if (activeModelId(device, readChosenId()) !== failed.id) return null;
  const installs = await refreshInstalls();
  const isInstalled = (id: string): boolean => Boolean(installs.get(id));
  const model = findFallback({ failed, device, health: readHealth(), isInstalled });
  return model && { model, isInstalled: isInstalled(model.id) };
};

const switchFrom = async (failed: LocalModel): Promise<LocalModel | null> => {
  const next = await findReplacement(failed);
  if (next) switchTo(next.model);
  return next?.model ?? null;
};

/** Keeps local jobs alive after a failed download. It never picks a model that is not here yet. */
export const returnToInstalled = async (failed: LocalModel): Promise<LocalModel | null> => {
  const next = await findReplacement(failed);
  if (!next?.isInstalled) return null;
  switchTo(next.model);
  return next.model;
};

/** Remembers that a model does not work here. Returns the model that replaces it, if any. */
export const markFailedAndSwitch = (
  model: LocalModel,
  message: string,
): Promise<LocalModel | null> => {
  markFailed(model.id, message.slice(0, MAX_ERROR_CHARS));
  return switchFrom(model);
};

/** The same during a job, where no card is on the screen to tell about it. */
export const handleModelFailure = async (model: LocalModel, message: string): Promise<void> => {
  const next = await markFailedAndSwitch(model, message);
  notifyError(`Modelis „${model.name}“ nepavyko šiame įrenginyje`, {
    description: `${message.slice(0, MAX_ERROR_CHARS)} ${next ? `Dabar naudojamas „${next.name}“.` : "Kitą modelį galite pasirinkti išplėstiniuose nustatymuose."}`,
    action: { label: "Nustatymai", onClick: () => navigate(settingsPath("ai")) },
  });
};

/** Goes before each use of a model, with its lock, because a resumed job would crash the tab again. */
export const recoverWithLock = async (): Promise<void> => {
  const id = takeCrashedModel();
  const model = id && findModel(id);
  if (model) await handleModelFailure(model, CRASH_ERROR);
};

/** Tells about a crash when the app opens. While another tab runs a model, its note is no crash. */
export const recoverFromCrash = async (): Promise<void> => {
  if (!hasCrashNote()) return;
  await navigator.locks.request(LOCAL_MODEL_LOCK, { ifAvailable: true }, (lock) =>
    lock ? recoverWithLock() : undefined,
  );
};
