import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useEvolu } from "@/db/evolu";
import { RatesSettings } from "@/features/costs/rates-settings";
import { SettingsBlock } from "@/features/settings/settings-block";
import { saveSettings, useSettings } from "@/features/settings/setting-store";
import { cheapDefault, modelsFor } from "./policy";
import { PolicyTable } from "./policy-table";

export const PolicySettings = () => {
  const db = useEvolu();
  const settings = useSettings();
  const { cheapModels, providerId, modelId } = settings;
  const { main, cheap } = modelsFor(settings, null);
  return (
    <SettingsBlock title="Automatinis modelių parinkimas">
      <p className="text-sm text-muted-foreground">
        Mygtukas rodo pakopą, modelį ir kainą, ir darbas jų nekeičia. Jei atsakymas nepavyksta,
        darbas sustoja. Kitą pakopą jis naudoja tik jums patvirtinus.
      </p>
      {providerId && (
        <label htmlFor="cheap-model" className="grid gap-1 text-sm">
          Pigus API modelis
          <Input
            id="cheap-model"
            key={providerId}
            placeholder={cheapDefault[providerId] || modelId}
            defaultValue={cheapModels[providerId]}
            onBlur={({ target }) =>
              saveSettings(db, {
                cheapModels: { ...cheapModels, [providerId]: target.value.trim() },
              })
            }
          />
        </label>
      )}
      <PolicyTable />
      <Button variant="outline" onClick={() => saveSettings(db, { policy: {}, triggers: {} })}>
        Atkurti numatytuosius
      </Button>
      {providerId && modelId && (
        <RatesSettings providerId={providerId} models={[...new Set([main, cheap])]} />
      )}
    </SettingsBlock>
  );
};
