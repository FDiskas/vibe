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

const switchFrom = async (failed: LocalModel): Promise<LocalModel | null> => {
  const device = await detectDevice();
  if (activeModelId(device, readChosenId()) !== failed.id) return null;
  const installs = await refreshInstalls();
  const next = findFallback({
    failed,
    device,
    health: readHealth(),
    isInstalled: (id) => Boolean(installs.get(id)),
  });
  if (next) switchTo(next);
  return next;
};

/** Remembers that a model does not work here, goes back to one that does, and says so. */
export const handleModelFailure = async (model: LocalModel, message: string): Promise<void> => {
  const error = message.slice(0, MAX_ERROR_CHARS);
  markFailed(model.id, error);
  const next = await switchFrom(model);
  notifyError(`Modelis „${model.name}“ nepavyko šiame įrenginyje`, {
    description: `${error} ${next ? `Dabar naudojamas „${next.name}“.` : "Kitą modelį galite pasirinkti DI nustatymuose."}`,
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
