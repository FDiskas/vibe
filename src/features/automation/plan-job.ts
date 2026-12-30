import type { Db } from "@/db/evolu";
import { loadAllRows } from "@/db/queries";
import { estimateCost } from "@/features/costs/estimate";
import { loadPricing } from "@/features/costs/pricing";
import { readBattery } from "@/features/jobs/job-conditions";
import { isPhone } from "@/features/local/device-info";
import { installedBytes } from "@/features/local/installs";
import { readHealth } from "@/features/local/model-health";
import { loadActiveModelId } from "@/features/local/use-local-model";
import { localModelFor, routeJob } from "@/features/routing/policy";
import type { Route } from "@/features/routing/route";
import { readSettings, resolveAiSetup } from "@/features/settings/setting-store";
import type { JobKind } from "@/shared/statuses";
import { automationPlanOf } from "./level";
import { paidAutomationBlocker, type AutomationBlocker } from "./paid-automation";
import { isLocalOnly, triggerOf } from "./triggers";

/** A phone that does not tell its charge cannot keep the promise about the battery. */
const canTellPower = async (): Promise<boolean> => !isPhone() || (await readBattery()) !== null;

export type PlannedJob =
  | { readonly route: Route }
  /** The blocker is null when the user can do nothing about it here, for example without a model. */
  | { readonly route: null; readonly blocker: AutomationBlocker | null };

const refuse = (blocker: AutomationBlocker | null): PlannedJob => ({ route: null, blocker });

const canRunLocally = async (model: string | null): Promise<boolean> =>
  model !== null &&
  !readHealth().failures[model] &&
  Boolean(await installedBytes(model)) &&
  (await canTellPower());

/** The route of a job that starts by itself, or the reason why it may not start now. */
export const planAutomaticJob = async (db: Db, kind: JobKind): Promise<PlannedJob> => {
  const [settingRows, credentials, jobs] = await Promise.all([
    loadAllRows(db, "setting"),
    loadAllRows(db, "credential"),
    loadAllRows(db, "jobLog"),
  ]);
  const settings = readSettings(settingRows);
  if (automationPlanOf(settings).level === "off") return refuse("off");
  if (triggerOf(kind, settings.triggers) !== "auto") return refuse(null);
  const setup = resolveAiSetup(settings, credentials);
  const local = localModelFor(kind, await loadActiveModelId());
  const canUseLocal = await canRunLocally(local);
  // Without a model on this device the small work goes to the provider, inside the budget. The
  // user's own choice of the local tier stays, so it never turns into a paid request.
  const usable = canUseLocal || settings.policy[kind] === "local" ? local : null;
  const now = Date.now();
  const pricing = await loadPricing(db);
  const planned = routeJob(kind, settings, setup, usable);
  const priced = { ...planned, ...estimateCost({ kind, route: planned, jobs, pricing, now }) };
  const route: Route = { ...priced, automatic: true };
  if (route.tier === "local") return canUseLocal ? { route } : refuse(null);
  if (!setup || isLocalOnly(kind)) return refuse(null);
  const { eurPerUsd } = pricing;
  const blocker = paidAutomationBlocker({ settings, route, jobs, eurPerUsd, now });
  return blocker ? refuse(blocker) : { route };
};
