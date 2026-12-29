import { describePrice } from "@/features/costs/estimate";
import { confirm } from "@/lib/confirm";
import { nameModel } from "./describe-route";
import { tiers, type Route } from "./route";

/** Without this answer no request leaves for a paid model after a failed job. */
export const confirmPaid = (
  work: string,
  route: Pick<Route, "tier" | "models" | "estimate" | "estimateLow">,
): Promise<boolean> =>
  confirm({
    title: "Siųsti užklausą į API?",
    description: `${work}. Pakopa: ${tiers[route.tier]}. Modelis: ${nameModel(route)}. Kaina: ${describePrice(route)}. Kol nepatvirtinsite, užklausa nebus išsiųsta.`,
    actionLabel: "Patvirtinti ir siųsti",
  });
