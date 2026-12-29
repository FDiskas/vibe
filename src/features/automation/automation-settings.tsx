import { useEffect, useState } from "react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { useEvolu } from "@/db/evolu";
import { BudgetInput } from "@/features/costs/budget-input";
import { readBattery } from "@/features/jobs/job-conditions";
import { isPhone } from "@/features/local/device-info";
import { CollapsibleBlock } from "@/features/settings/settings-block";
import { saveSettings, useSettings } from "@/features/settings/setting-store";

/** A phone that hides its charge never runs automatic jobs, and the user must know why. */
const useHidesCharge = (): boolean => {
  const [hidesCharge, setHidesCharge] = useState(false);
  useEffect(() => {
    if (isPhone()) void readBattery().then((battery) => setHidesCharge(battery === null));
  }, []);
  return hidesCharge;
};

export const AutomationSettings = () => {
  const db = useEvolu();
  const { paidAutomation, budget, batteryThreshold } = useSettings();
  const hidesCharge = useHidesCharge();
  return (
    <CollapsibleBlock
      title="Automatiniai darbai"
      summary={
        paidAutomation
          ? "Patys pasileidžia lokalūs ir mokami darbai"
          : "Patys pasileidžia tik nemokami lokalūs darbai"
      }
      info="Lokalūs darbai pasileidžia patys, kai modelis atsisiųstas ir ši kortelė matoma. Vienu metu veikia vienas lokalus darbas. Nepavykęs darbas sustoja ir klausia jūsų."
    >
      <label htmlFor="battery-threshold" className="grid gap-1 text-sm">
        Telefone be įkroviklio: mažiausias baterijos lygis (%)
        <Input
          id="battery-threshold"
          key={batteryThreshold}
          type="number"
          min="0"
          max="100"
          required
          defaultValue={batteryThreshold}
          onBlur={({ target }) => {
            if (target.validity.valid) saveSettings(db, { batteryThreshold: Number(target.value) });
          }}
        />
      </label>
      {hidesCharge && (
        <p className="text-sm text-muted-foreground">
          Ši naršyklė nerodo baterijos lygio, todėl šiame telefone automatiniai darbai
          nepasileidžia.
        </p>
      )}
      <Label className="min-h-11 cursor-pointer justify-between">
        Leisti automatinius mokamus darbus
        <Switch
          checked={paidAutomation}
          onCheckedChange={(isAllowed) => saveSettings(db, { paidAutomation: isAllowed })}
        />
      </Label>
      {paidAutomation && (
        <>
          <BudgetInput />
          <p className="text-sm text-muted-foreground">
            {budget > 0
              ? "Mokamas darbas nepasileis pats, jei viršytų šį biudžetą arba jei jo kaina nežinoma."
              : "Įrašykite mėnesio biudžetą. Be jo mokami darbai patys nepasileidžia."}
          </p>
        </>
      )}
    </CollapsibleBlock>
  );
};
