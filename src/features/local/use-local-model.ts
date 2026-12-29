import { useMemo } from "react";
import { LOCAL_KEYS } from "@/lib/local-keys";
import { useLocalValue } from "@/lib/local-store";
import { activeModelId, readChosenId } from "./model-choice";
import { parseHealth, type ModelHealth } from "./model-health";
import { detectDevice, useDevice } from "./use-device";

/** The model that the user picked for this device, outside React. */
export const loadActiveModelId = async (): Promise<string | null> =>
  activeModelId(await detectDevice(), readChosenId());

export const useModelHealth = (): ModelHealth => {
  const stored = useLocalValue(LOCAL_KEYS.localModelHealth);
  return useMemo(() => parseHealth(stored), [stored]);
};

export const useActiveModelId = (): string | null => {
  const device = useDevice();
  const chosenId = useLocalValue(LOCAL_KEYS.localModel);
  return device && activeModelId(device, chosenId);
};
