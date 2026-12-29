import { LOCAL_KEYS } from "./local-keys";
import { readLocal, writeLocal } from "./local-store";

export const getDeviceId = (): string => {
  const stored = readLocal(LOCAL_KEYS.deviceId);
  if (stored) return stored;
  const created = crypto.randomUUID();
  writeLocal(LOCAL_KEYS.deviceId, created);
  return created;
};
