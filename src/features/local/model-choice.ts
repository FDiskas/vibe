import { LOCAL_KEYS } from "@/lib/local-keys";
import { readLocal, writeLocal } from "@/lib/local-store";
import { curatedModelsFor, defaultModelId } from "./curated-models";
import type { DeviceInfo } from "./device-info";
import { findModel, rememberModel } from "./known-models";
import type { LocalModel } from "./local-model";
import { fitOf } from "./model-fit";
import { forgetFailure, type ModelHealth } from "./model-health";

/** The model that local jobs use on this device, or null when none can run. */
export const activeModelId = (device: DeviceInfo, chosenId: string | null): string | null =>
  device.blocker ? null : (chosenId ?? defaultModelId(device));

export const readChosenId = (): string | null => readLocal(LOCAL_KEYS.localModel);

const writeChosenId = (id: string): void => writeLocal(LOCAL_KEYS.localModel, id);

/** The choice stays on this device, because a phone and a computer need different models. */
export const chooseModel = (model: LocalModel): void => {
  rememberModel(model);
  forgetFailure(model.id);
  writeChosenId(model.id);
};

interface FallbackOptions {
  readonly failed: LocalModel;
  readonly device: DeviceInfo;
  readonly health: ModelHealth;
  readonly isInstalled: (id: string) => boolean;
}

/** First what worked here before, and otherwise the best verified model that needs less memory. */
export const findFallback = ({
  failed,
  device,
  health,
  isInstalled,
}: FallbackOptions): LocalModel | null => {
  const isUsable = ({ id }: LocalModel): boolean => id !== failed.id && !health.failures[id];
  const working = health.working.flatMap((id) => findModel(id) ?? []).filter(isUsable);
  const lighter = curatedModelsFor(device)
    .filter((model) => isUsable(model) && fitOf(model, device).fit !== "unsupported")
    .filter(({ memoryBytes }) => memoryBytes < failed.memoryBytes)
    .toSorted((a, b) => b.memoryBytes - a.memoryBytes);
  const candidates = [...working, ...lighter];
  return candidates.find(({ id }) => isInstalled(id)) ?? candidates[0] ?? null;
};

export const switchTo = ({ id }: LocalModel): void => writeChosenId(id);
