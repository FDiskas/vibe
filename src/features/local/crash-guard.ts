import { LOCAL_KEYS } from "@/lib/local-keys";
import { readLocal, writeLocal } from "@/lib/local-store";

const setRunning = (id: string | null): void => writeLocal(LOCAL_KEYS.runningLocalModel, id);
const clear = (): void => setRunning(null);

/**
 * Leaves a note while a model works in a visible tab. A closed or hidden tab removes it, so a note
 * that stays means that the tab stopped by itself, most often because the memory ran out.
 */
export const guardAgainstCrash = async <Result>(
  id: string,
  work: () => Promise<Result>,
): Promise<Result> => {
  const update = (): void => setRunning(document.visibilityState === "visible" ? id : null);
  update();
  document.addEventListener("visibilitychange", update);
  window.addEventListener("pagehide", clear);
  try {
    return await work();
  } finally {
    document.removeEventListener("visibilitychange", update);
    window.removeEventListener("pagehide", clear);
    clear();
  }
};

export const hasCrashNote = (): boolean => readLocal(LOCAL_KEYS.runningLocalModel) !== null;

/**
 * The model that stopped an earlier tab, or null. Call it only with the lock of the local model:
 * then no other tab runs a model, so a note that is still there is from a crash.
 */
export const takeCrashedModel = (): string | null => {
  const id = readLocal(LOCAL_KEYS.runningLocalModel);
  if (id) clear();
  return id;
};
