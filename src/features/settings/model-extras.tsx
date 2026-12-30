import { useRef } from "react";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { useEvolu } from "@/db/evolu";
import { ExchangeRateSettings } from "@/features/costs/exchange-rate-settings";
import { RatesSettings } from "@/features/costs/rates-settings";
import { SelectedPrice } from "@/features/openrouter/selected-price";
import { modelsFor } from "@/features/routing/policy";
import { defaultCapabilities, type ModelCapabilities } from "@/shared/providers";
import { saveSettings, useSettings } from "./setting-store";
import { SettingsBlock } from "./settings-block";
import { PRICES_HASH, useCardFromAddress } from "./settings-link";

const CAPABILITY_LABELS: Record<keyof ModelCapabilities, string> = {
  webSearch: "Paieška internete",
  structuredOutput: "Struktūruoti atsakymai",
  vision: "Vaizdų supratimas",
};
const CAPABILITIES = Object.keys(CAPABILITY_LABELS) as Array<keyof ModelCapabilities>;

export const CapabilitySettings = () => {
  const db = useEvolu();
  const { providerId, modelId, modelCapabilities } = useSettings();
  if (!providerId || !modelId) return null;
  const capabilities = modelCapabilities ?? defaultCapabilities(providerId, modelId);
  return (
    <SettingsBlock
      title="Modelio galimybės"
      info="Programa jas nustato pagal modelį. Keiskite tik tada, kai tiekėjas modelį aprašo kitaip."
    >
      <div>
        {CAPABILITIES.map((key) => (
          <Label key={key} className="min-h-11 cursor-pointer justify-between font-normal">
            {CAPABILITY_LABELS[key]}
            <Switch
              checked={capabilities[key]}
              onCheckedChange={(checked) =>
                saveSettings(db, { modelCapabilities: { ...capabilities, [key]: checked } })
              }
            />
          </Label>
        ))}
      </div>
    </SettingsBlock>
  );
};

export const PriceSettings = () => {
  const settings = useSettings();
  const { providerId, modelId } = settings;
  const card = useRef<HTMLDivElement>(null);
  useCardFromAddress(PRICES_HASH, card);
  if (!providerId || !modelId) return null;
  const { main, cheap } = modelsFor(settings, null);
  const models = [...new Set([main, cheap])];
  return (
    <SettingsBlock
      title="Kainų lentelė"
      focusRef={card}
      info="OpenRouter kainos ateina iš jo katalogo. Kitų tiekėjų trūkstamas kainas įrašykite patys."
    >
      {providerId === "openrouter" ? (
        models.map((model) => (
          <div key={model} className="grid gap-1">
            <p className="text-sm break-all">{model}</p>
            <SelectedPrice model={model} />
          </div>
        ))
      ) : (
        <RatesSettings providerId={providerId} models={models} />
      )}
      <ExchangeRateSettings />
    </SettingsBlock>
  );
};
