import { useEffect, useState } from "react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { useEvolu } from "@/db/evolu";
import { readBattery } from "@/features/jobs/job-conditions";
import { isPhone } from "@/features/local/device-info";
import { CollapsibleBlock } from "@/features/settings/settings-block";
import { saveSettings, useSettings } from "@/features/settings/setting-store";

/** A phone that hides its charge never runs automatic local jobs, and the user must know why. */
const useHidesCharge = (): boolean => {
  const [hidesCharge, setHidesCharge] = useState(false);
  useEffect(() => {
    if (isPhone()) void readBattery().then((battery) => setHidesCharge(battery === null));
  }, []);
  return hidesCharge;
};

/** When the automatic work of the models on this device may run. */
export const BackgroundSettings = () => {
  const db = useEvolu();
  const { pausesWhenHidden, batteryThreshold } = useSettings();
  const hidesCharge = useHidesCharge();
  return (
    <CollapsibleBlock
      title="Darbas šiame įrenginyje"
      summary={
        pausesWhenHidden
          ? "Vietiniai modeliai pristabdomi, kai atveriate kitą kortelę"
          : "Vietiniai modeliai dirba ir tada, kai atveriate kitą kortelę"
      }
      info="Taisyklės galioja tik automatiniams vietinių modelių darbams. Darbai per DI tiekėją tęsiasi visada."
    >
      <Label className="min-h-11 cursor-pointer justify-between gap-4 font-normal">
        Pristabdyti, kai atveriu kitą kortelę
        <Switch
          checked={pausesWhenHidden}
          onCheckedChange={(isOn) => saveSettings(db, { pausesWhenHidden: isOn })}
        />
      </Label>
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
          Ši naršyklė nerodo baterijos lygio, todėl šiame telefone automatiniai vietiniai darbai
          nepasileidžia.
        </p>
      )}
    </CollapsibleBlock>
  );
};
