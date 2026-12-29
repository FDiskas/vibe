import { describePrice } from "@/features/costs/estimate";
import { models as localModels } from "@/features/local/models";
import { tiers, type Route } from "./route";

export const nameModel = ({ tier, models }: Pick<Route, "tier" | "models">): string => {
  const model = models[tier];
  return localModels[model]?.name ?? (model || "pasirinkite modelį");
};

/** The promise of a button: the tier, the model and the price of the job that it starts. */
export const describeRoute = (route: Route): string =>
  `${tiers[route.tier]} ${nameModel(route)} · ${describePrice(route.estimate)}`;
