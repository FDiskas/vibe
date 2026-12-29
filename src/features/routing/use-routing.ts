import { useAllRows } from "@/db/queries";
import { triggerOf } from "@/features/automation/triggers";
import { estimateCost } from "@/features/costs/estimate";
import { usePricing } from "@/features/costs/pricing";
import { describeBlocker } from "@/features/local/describe-download";
import { useDownloadText } from "@/features/local/download-store";
import { useInstalls } from "@/features/local/installs";
import { findModel, nameLocalModel } from "@/features/local/known-models";
import type { LocalModel } from "@/features/local/local-model";
import { useDevice } from "@/features/local/use-device";
import { useActiveModelId, useModelHealth } from "@/features/local/use-local-model";
import { useAiSetup, useSettings } from "@/features/settings/setting-store";
import { useNow } from "@/lib/use-now";
import type { JobKind } from "@/shared/statuses";
import { defaults, explain, localBlocker, localModelFor, routeJob } from "./policy";
import type { Route, Tier } from "./route";

const CHECKING = "Tikrinama WebGPU…";

/** Everything that a button needs to name the tier, the model and the price before the click. */
export const useRouting = (kind: JobKind) => {
  const settings = useSettings();
  const setup = useAiSetup();
  const device = useDevice();
  const { failures } = useModelHealth();
  const installs = useInstalls();
  const jobs = useAllRows("jobLog");
  const pricing = usePricing();
  const now = useNow(false);
  const local = localModelFor(kind, useActiveModelId());
  const downloadBlocker = useDownloadText(local ?? "", describeBlocker);

  const plan = (override?: Tier): Route => {
    const route = routeJob(kind, settings, setup, local, override);
    return { ...route, ...estimateCost({ kind, route, jobs, pricing, now }) };
  };

  /** Why the local tier cannot take this kind of job on this device, or null when it can. */
  const localReason = ((): string | null => {
    if (!device) return CHECKING;
    if (device.blocker) return `Lokalūs modeliai neveikia: ${device.blocker}`;
    if (local && failures[local])
      return `Modelis ${nameLocalModel(local)} nepavyko šiame įrenginyje. Pasirinkite kitą išplėstiniuose nustatymuose`;
    return localBlocker(kind, local);
  })();

  const isLocal = (override?: Tier): boolean =>
    (override ?? settings.policy[kind] ?? defaults[kind][0]) === "local";

  /** Why a job with the wanted tier cannot start now, or null when it can. */
  const blockerOf = (override?: Tier): string | null => {
    if (!isLocal(override)) return null;
    // Without an override such a job already shows an API tier on its button.
    if (device && !override && plan().tier !== "local") return null;
    if (localReason) return localReason;
    return installs ? downloadBlocker : "Tikrinama, ar modelis atsisiųstas…";
  };

  /** The model that the job asks to download first, or null when nothing is missing. */
  const missingModel = (override?: Tier): LocalModel | null => {
    if (!local || plan(override).tier !== "local" || !installs || installs.get(local)) return null;
    return findModel(local) ?? null;
  };

  return {
    plan,
    blockerOf,
    missingModel,
    hasApi: setup !== null,
    isOffered: triggerOf(kind, settings.triggers) !== "off",
    localReason: device ? localReason : null,
    explanation: [
      explain(kind, settings, plan()),
      ...(device?.blocker ? [`Lokalūs modeliai neveikia: ${device.blocker}.`] : []),
    ].join(" "),
  };
};
