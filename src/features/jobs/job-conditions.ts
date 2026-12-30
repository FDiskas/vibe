import { isPhone } from "@/features/local/device-info";
import type { Settings } from "@/features/settings/setting-store";
import type { WaitReason } from "./job-note";

export interface Battery extends EventTarget {
  readonly charging: boolean;
  /** From 0 to 1. */
  readonly level: number;
}

const PERCENT = 100;

export const readBattery = async (): Promise<Battery | null> => {
  const { getBattery } = navigator as Navigator & { getBattery?: () => Promise<Battery> };
  try {
    return (await getBattery?.call(navigator)) ?? null;
  } catch {
    return null;
  }
};

export const hasEnoughPower = (
  { charging, level }: Pick<Battery, "charging" | "level">,
  thresholdPercent: number,
): boolean => charging || level * PERCENT >= thresholdPercent;

const nextChange = (
  sources: ReadonlyArray<readonly [target: EventTarget, event: string]>,
  signal: AbortSignal,
): Promise<void> =>
  new Promise((resolve, reject) => {
    const listeners = new AbortController();
    const settle = (finish: () => void) => () => {
      listeners.abort();
      finish();
    };
    const options = { signal: listeners.signal };
    for (const [target, event] of sources) target.addEventListener(event, settle(resolve), options);
    signal.addEventListener(
      "abort",
      settle(() => reject(signal.reason)),
      options,
    );
    if (signal.aborted) settle(() => reject(signal.reason))();
  });

export const waitUntilOnline = async (signal: AbortSignal): Promise<void> => {
  while (!navigator.onLine) await nextChange([[window, "online"]], signal);
};

export const isTabVisible = (): boolean => document.visibilityState === "visible";

interface ConvenienceOptions {
  readonly rules: Pick<Settings, "batteryThreshold" | "pausesWhenHidden">;
  readonly signal: AbortSignal;
  readonly onWait: (reason: WaitReason) => void;
}

/** Automatic local work can stop in a hidden tab, and on a phone it needs enough power. */
export const waitUntilConvenient = async ({
  rules: { batteryThreshold, pausesWhenHidden },
  signal,
  onWait,
}: ConvenienceOptions): Promise<void> => {
  const battery = isPhone() ? await readBattery() : null;
  const reasonToWait = (): WaitReason | null => {
    if (pausesWhenHidden && !isTabVisible()) return "hidden";
    return battery && !hasEnoughPower(battery, batteryThreshold) ? "battery" : null;
  };
  for (let reason = reasonToWait(); reason; reason = reasonToWait()) {
    onWait(reason);
    await nextChange(
      [
        [document, "visibilitychange"],
        ...(battery
          ? ([
              [battery, "chargingchange"],
              [battery, "levelchange"],
            ] as const)
          : []),
      ],
      signal,
    );
  }
};

/** Aborts with the given reason when the user leaves the tab. */
export const abortWhenHidden = (
  reason: Error,
): { readonly signal: AbortSignal; readonly stop: () => void } => {
  const abort = new AbortController();
  const check = (): void => {
    if (!isTabVisible()) abort.abort(reason);
  };
  document.addEventListener("visibilitychange", check);
  check();
  return {
    signal: abort.signal,
    stop: () => document.removeEventListener("visibilitychange", check),
  };
};
