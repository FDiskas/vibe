import { useEffect, useState } from "react";
import { inspectDevice, type DeviceInfo } from "./device-info";

let detected: Promise<DeviceInfo> | undefined;
export const detectDevice = (): Promise<DeviceInfo> => (detected ??= inspectDevice());

/** Null until the browser answers. */
export const useDevice = (): DeviceInfo | null => {
  const [device, setDevice] = useState<DeviceInfo | null>(null);
  useEffect(() => {
    void detectDevice().then(setDevice);
  }, []);
  return device;
};
