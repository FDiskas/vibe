import { useEffect } from "react";
import { useEvolu } from "@/db/evolu";
import { recordPrice } from "@/features/costs/price-snapshot-store";
import { useSnapshots } from "@/features/costs/pricing";
import { modelsFor } from "@/features/routing/policy";
import { useSettings } from "@/features/settings/setting-store";
import { offersInForce } from "./offers";
import { useCatalog, useOffers } from "./use-catalog";

const ModelPriceRecorder = ({ model }: { readonly model: string }) => {
  const db = useEvolu();
  const snapshots = useSnapshots();
  const catalog = useCatalog();
  const offers = useOffers(model);
  const base = catalog.value?.find(({ id }) => id === model)?.price;
  // A version waits for both lists, so one price change does not need two versions.
  const isReady = !catalog.isLoading && !offers.isLoading;
  const observedOffers = offersInForce(offers, catalog.savedAt);
  useEffect(() => {
    if (base && isReady) recordPrice(db, snapshots, { model, base, offers: observedOffers });
  }, [db, snapshots, model, base, isReady, observedOffers]);
  return null;
};

/**
 * Saves a new price version when a model in use gets another price. It stays mounted, so the
 * catalog renews itself and the price rows stay loaded for every AI button.
 */
export const PriceRecorder = () => {
  const settings = useSettings();
  useSnapshots();
  if (settings.providerId !== "openrouter") return null;
  const { main, cheap } = modelsFor(settings, null);
  return [...new Set([main, cheap])]
    .filter(Boolean)
    .map((model) => <ModelPriceRecorder key={model} model={model} />);
};
