import { latestSnapshot, possiblePrices } from "@/features/costs/price-snapshot";
import { isFreeModel } from "@/features/costs/prices";
import { useSnapshots } from "@/features/costs/pricing";
import { useExchangeRate } from "@/features/costs/use-exchange-rate";
import { formatDateTime } from "@/lib/format";
import { describeDollarPrices, describeEuroPrices } from "./price-text";
import { useCatalog, useOffers } from "./use-catalog";

/** Why the saved price is missing or not complete, or null when it is fine. */
const usePriceNote = (model: string, hasSnapshot: boolean): string | null => {
  const catalog = useCatalog();
  const offers = useOffers(model);
  if (!hasSnapshot) {
    if (catalog.isLoading || offers.isLoading) return "Gaunama modelio kaina…";
    const listed = catalog.value?.find(({ id }) => id === model);
    if (listed) return "Kaina priklauso nuo parinkto modelio. Tikslią sumą rodys darbo įrašas.";
    return "Modelio kainos kataloge nėra. Tikslią sumą rodys darbo įrašas.";
  }
  return offers.error && !offers.value
    ? "Atskirų tiekėjų kainų gauti nepavyko, todėl rodoma paskutinė žinoma kaina."
    : null;
};

/** The price version that the next job uses, with the range of the providers. */
export const SelectedPrice = ({ model }: { readonly model: string }) => {
  const snapshot = latestSnapshot(useSnapshots(), model);
  const { eurPerUsd } = useExchangeRate();
  const note = usePriceNote(model, snapshot !== undefined);
  if (isFreeModel(model)) return <p className="text-sm">Nemokamas · 0 €</p>;
  const prices = snapshot && possiblePrices(snapshot);
  return (
    <div
      data-testid="selected-price"
      className="grid gap-0.5 text-xs text-muted-foreground tabular-nums [overflow-wrap:anywhere]"
    >
      {snapshot && prices && (
        <>
          <p className="text-sm text-foreground">{describeDollarPrices(prices)}</p>
          <p>
            {describeEuroPrices(prices, eurPerUsd)} · kaina nuo {formatDateTime(snapshot.since)}
          </p>
        </>
      )}
      {note && <p>{note}</p>}
    </div>
  );
};
