import { useAllRows } from "@/db/queries";
import { useExchangeRate } from "@/features/costs/use-exchange-rate";
import { useIsPriceUnknown } from "@/features/routing/use-price-unknown";
import { useAiSetup, useSettings } from "@/features/settings/setting-store";
import { useNow } from "@/lib/use-now";
import { automationPlanOf } from "./level";
import { spentInMonth, type AutomationBlocker } from "./paid-automation";

/** What is left matters only against a real job. Less than this pays for none. */
const SMALLEST_JOB_EUR = 0.001;

export const useSpentThisMonth = (): number => {
  const jobs = useAllRows("jobLog");
  const { eurPerUsd } = useExchangeRate();
  return spentInMonth({ jobs, eurPerUsd, now: useNow(false) });
};

/** Why automation stands still for the whole app, or null while it works or is off by choice. */
export const useAutomationPause = (): Extract<
  AutomationBlocker,
  "budget" | "unknown-price"
> | null => {
  const { level, cap } = automationPlanOf(useSettings());
  const hasAi = useAiSetup() !== null;
  const spent = useSpentThisMonth();
  const isPriceUnknown = useIsPriceUnknown();
  if (!hasAi || level === "off" || cap <= 0) return null;
  if (isPriceUnknown) return "unknown-price";
  return cap - spent < SMALLEST_JOB_EUR ? "budget" : null;
};
