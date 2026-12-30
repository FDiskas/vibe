import { describePrice } from "@/features/costs/estimate";
import { describeRoundedPrice } from "@/features/costs/rounded-price";
import { confirm } from "@/lib/confirm";
import { nameModel } from "./describe-route";
import { tiers, type Route } from "./route";

const NOT_SENT_YET = "Kol nepatvirtinsite, užklausa nebus išsiųsta.";

/** Without this answer no request leaves for a paid model after a failed job. */
export const confirmPaid = (
  work: string,
  { estimate }: Pick<Route, "estimate">,
): Promise<boolean> =>
  confirm({
    title: "Bandyti su stipresniu modeliu?",
    description: `${work}. Kaina: ${describeRoundedPrice(estimate)}. ${NOT_SENT_YET}`,
    actionLabel: "Bandyti",
  });

/** The replay belongs to the advanced settings, so it also names the tier and the model. */
export const confirmReplay = (
  route: Pick<Route, "tier" | "models" | "estimate" | "estimateLow">,
): Promise<boolean> =>
  confirm({
    title: "Pakartoti užklausą?",
    description: `Pakopa: ${tiers[route.tier]}. Modelis: ${nameModel(route)}. Kaina: ${describePrice(route)}. ${NOT_SENT_YET}`,
    actionLabel: "Pakartoti",
  });
