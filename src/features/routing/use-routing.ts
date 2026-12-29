import { useAllRows } from "@/db/queries";
import { triggerOf } from "@/features/automation/triggers";
import { estimateCost } from "@/features/costs/estimate";
import { models as localModels } from "@/features/local/models";
import { isDeviceChecked, useDevice, useInstalled } from "@/features/local/runtime";
import { useAiSetup, useSettings } from "@/features/settings/setting-store";
import { useNow } from "@/lib/use-now";
import type { JobKind } from "@/shared/statuses";
import { defaults, explain, localBlocker, localModelFor, routeJob } from "./policy";
import type { Route, Tier } from "./route";

export interface RouteBlocker {
  readonly text: string;
  /** True when the user can solve it with a download in Settings. */
  readonly needsDownload: boolean;
}

const blocked = (text: string): RouteBlocker => ({ text, needsDownload: false });

/** Everything that a button needs to name the tier, the model and the price before the click. */
export const useRouting = (kind: JobKind) => {
  const settings = useSettings();
  const setup = useAiSetup();
  const device = useDevice();
  const jobs = useAllRows("jobLog");
  const now = useNow(false);
  const local = localModelFor(kind, device.model);
  const isInstalled = useInstalled(local ?? "");

  const plan = (override?: Tier): Route => {
    const route = routeJob(kind, settings, setup, local, override);
    const estimate = estimateCost({ kind, route, jobs, rates: settings.rates, now });
    return { ...route, estimate };
  };

  /** Why this device cannot run the job now with the wanted tier, or null when it can. */
  const blockerOf = (override?: Tier): RouteBlocker | null => {
    const wanted = override ?? settings.policy[kind] ?? defaults[kind][0];
    if (wanted !== "local") return null;
    if (!isDeviceChecked(device)) return blocked(device.reason);
    const reason = localBlocker(kind, local);
    // Without an override such a job already shows an API tier on its button.
    if (reason || !local) return override ? blocked(reason ?? device.reason) : null;
    if (isInstalled === null) return blocked("Tikrinama, ar modelis atsisiųstas…");
    const { name, mb } = localModels[local] ?? { name: local, mb: 0 };
    return isInstalled
      ? null
      : { text: `Modelis ${name} neatsisiųstas (apie ${mb} MB)`, needsDownload: true };
  };

  return {
    plan,
    blockerOf,
    hasApi: setup !== null,
    isOffered: triggerOf(kind, settings.triggers) !== "off",
    localReason: isDeviceChecked(device) ? localBlocker(kind, local) : null,
    explanation: [explain(kind, settings, plan()), ...(local ? [] : [device.reason])].join(" "),
  };
};
