import type { Settings } from "@/features/settings/setting-store";

export const AUTOMATION_LEVELS = ["off", "standard", "full"] as const;
export type AutomationLevel = (typeof AUTOMATION_LEVELS)[number];

export const RECOMMENDED_LEVEL: AutomationLevel = "standard";
/** Euros for a month. */
export const RECOMMENDED_BUDGET = 5;

export const LEVEL_TEXTS: Record<
  AutomationLevel,
  { readonly label: string; readonly detail: string }
> = {
  standard: {
    label: "Įprasta",
    detail: "Amber pati ruošia klausimus, tikrina prieštaravimus ir parašo aprašymą",
  },
  full: {
    label: "Visa",
    detail: "Dar ir pati patikrina įgyvendinamumą. Ši patikra brangiausia",
  },
  off: {
    label: "Išjungta",
    detail: "Kiekvieną žingsnį paleidžiate patys ir prieš tai matote kainą",
  },
};

export interface AutomationPlan {
  readonly level: AutomationLevel;
  /** Euros for a month. Zero allows only free work. */
  readonly cap: number;
}

/** Until the user chooses, automation runs at the recommended level and cap. */
export const automationPlanOf = ({
  automationLevel,
  paidAutomation,
  budget,
}: Pick<Settings, "automationLevel" | "paidAutomation" | "budget">): AutomationPlan => ({
  level: automationLevel ?? RECOMMENDED_LEVEL,
  cap: automationLevel === null && paidAutomation === false ? 0 : (budget ?? RECOMMENDED_BUDGET),
});
