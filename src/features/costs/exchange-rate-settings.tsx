import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useEvolu } from "@/db/evolu";
import { nowIso } from "@/db/values";
import { saveSettings, useSettings } from "@/features/settings/setting-store";
import { describeExchangeRate } from "./rate-text";
import { useExchangeRate } from "./use-exchange-rate";

const DATE_LENGTH = "2026-01-01".length;

/** An empty field means the daily rate of the ECB. */
export const ExchangeRateSettings = () => {
  const db = useEvolu();
  const { exchangeRate: manual } = useSettings();
  const rate = useExchangeRate();

  const save = (input: HTMLInputElement): void => {
    if (!input.validity.valid || input.value === String(manual?.eurPerUsd ?? "")) return;
    saveSettings(db, {
      exchangeRate:
        input.value === ""
          ? null
          : { eurPerUsd: Number(input.value), date: nowIso().slice(0, DATE_LENGTH) },
    });
  };

  return (
    <div className="grid gap-2">
      <label htmlFor="exchange-rate" className="grid gap-1 text-sm">
        Savas kursas (€ už 1 USD) · tuščia – ECB dienos kursas
        <Input
          id="exchange-rate"
          key={manual?.eurPerUsd ?? "ecb"}
          type="number"
          step="any"
          min="0.0001"
          defaultValue={manual?.eurPerUsd}
          onBlur={({ target }) => save(target)}
        />
      </label>
      <p className="text-xs text-muted-foreground tabular-nums">
        {describeExchangeRate(rate)}. Kursas keičia tik rodomus eurus, o įrašytos sumos doleriais
        lieka tokios pačios.
      </p>
      {manual && (
        <Button
          variant="outline"
          className="justify-self-start"
          onClick={() => saveSettings(db, { exchangeRate: null })}
        >
          Naudoti ECB kursą
        </Button>
      )}
    </div>
  );
};
