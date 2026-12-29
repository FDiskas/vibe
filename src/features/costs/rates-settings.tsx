import { useState } from "react";
import { Disclosure } from "@/components/disclosure";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useEvolu } from "@/db/evolu";
import { saveSettings, useSettings } from "@/features/settings/setting-store";
import { useNow } from "@/lib/use-now";
import type { ProviderId } from "@/shared/providers";
import { getPrice, isFreeModel, isPriceMissing, rateKey, type Rates } from "./prices";
import { describeRate } from "./rate-text";
import { useExchangeRate } from "./use-exchange-rate";

const RATE_LABELS = ["Įvestis", "Talpykla", "Išvestis"];
const DATE_LENGTH = "2026-01-01".length;
const EURO_DECIMALS = 6;

interface RatesEditorProps {
  readonly providerId: ProviderId;
  readonly model: string;
  readonly date: string;
}

const RatesEditor = ({ providerId, model, date }: RatesEditorProps) => {
  const db = useEvolu();
  const { rates } = useSettings();
  const { eurPerUsd } = useExchangeRate();
  if (isFreeModel(model)) return <p className="text-sm break-all">{model} · 0 €</p>;

  const id = rateKey(providerId, model);
  const listed = providerId === "custom" ? undefined : getPrice(model, date);
  const values =
    rates[id] ??
    listed?.rates.map((dollars) => Number((dollars * eurPerUsd).toFixed(EURO_DECIMALS)));
  return (
    <form
      className="grid gap-2"
      onSubmit={(event) => {
        event.preventDefault();
        const data = new FormData(event.currentTarget);
        const next = RATE_LABELS.map((label) => Number(data.get(label))) as Rates;
        saveSettings(db, { rates: { ...rates, [id]: next } });
      }}
    >
      <p className="text-sm break-all">{model}</p>
      <div className="grid grid-cols-3 gap-1">
        {RATE_LABELS.map((label, index) => (
          <label className="min-w-0 text-xs" key={label}>
            {label}
            <Input
              name={label}
              required
              type="number"
              min="0"
              step="any"
              defaultValue={values?.[index]}
            />
          </label>
        ))}
      </div>
      <Button variant="outline" className="justify-self-start">
        Išsaugoti tarifus
      </Button>
    </form>
  );
};

interface RatesSettingsProps {
  readonly providerId: ProviderId;
  readonly models: ReadonlyArray<string>;
}

/** Shows the rates in use and offers to add a model that the price table does not have. */
export const RatesSettings = ({ providerId, models }: RatesSettingsProps) => {
  const { rates } = useSettings();
  const { eurPerUsd } = useExchangeRate();
  const [isOpen, setIsOpen] = useState(false);
  const date = new Date(useNow(false)).toISOString().slice(0, DATE_LENGTH);
  const missing = models.filter((model) => isPriceMissing(providerId, model, { date, rates }));
  return (
    <div className="grid gap-2">
      {missing.length > 0 && !isOpen && (
        <div role="note" className="grid gap-2 rounded-md bg-warning p-3 text-warning-foreground">
          <p className="text-sm [overflow-wrap:anywhere]">
            Kainų lentelėje nėra: {missing.join(", ")}. Kol kainos neįrašysite, darbų kaina bus
            nežinoma.
          </p>
          <Button
            variant="outline"
            className="justify-self-start text-foreground"
            onClick={() => setIsOpen(true)}
          >
            Pridėti į kainų lentelę
          </Button>
        </div>
      )}
      <Disclosure
        title="Tarifai · € už milijoną žetonų"
        open={isOpen}
        onToggle={({ currentTarget }) => setIsOpen(currentTarget.open)}
      >
        <p className="mb-3 text-xs text-muted-foreground">
          {describeRate(eurPerUsd)}. Įrašyti tarifai taikomi tik naujiems darbams. Pirmas įvertis
          remiasi 1 500 įvesties ir iki 600 išvesties žetonų. Vėliau naudojamas paskutinių 20
          užklausų vidurkis.
        </p>
        <div className="grid gap-4">
          {models.map((model) => (
            <RatesEditor
              key={providerId + model}
              providerId={providerId}
              model={model}
              date={date}
            />
          ))}
        </div>
      </Disclosure>
    </div>
  );
};
