import { describePrice } from "@/features/costs/estimate";
import { nameLocalModel } from "@/features/local/known-models";
import { tiers, type Route } from "./route";

export const nameModel = ({ tier, models }: Pick<Route, "tier" | "models">): string => {
  const model = models[tier];
  if (!model) return "pasirinkite modelį";
  return tier === "local" ? nameLocalModel(model) : model;
};

/** The promise of a button: the tier, the model and the price of the job that it starts. */
export const describeRoute = (route: Route): string =>
  `${tiers[route.tier]} ${nameModel(route)} · ${describePrice(route.estimate)}`;
