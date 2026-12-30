import { ChoiceCards } from "@/components/choice-cards";
import { useEvolu } from "@/db/evolu";
import { SettingsBlock } from "@/features/settings/settings-block";
import { saveSettings, useSettings } from "@/features/settings/setting-store";
import { notifyWithUndo } from "@/lib/notify";
import { DEFAULT_QUALITY, QUALITY_PRESETS, QUALITY_TEXTS, type QualityPreset } from "./quality";

/** One choice instead of a tier for each job. The matrix stays among the advanced settings. */
export const QualitySettings = () => {
  const db = useEvolu();
  const { quality, policy } = useSettings();
  const hasOwnTiers = Object.keys(policy).length > 0;

  const choose = (preset: QualityPreset): void => {
    saveSettings(db, { quality: preset, policy: {} });
    if (hasOwnTiers)
      notifyWithUndo("Kokybė taikoma visiems darbams", () => saveSettings(db, { quality, policy }));
  };
  return (
    <SettingsBlock title="Atsakymų kokybė">
      <ChoiceCards
        legend="Atsakymų kokybė"
        choices={QUALITY_PRESETS.map((preset) => ({
          id: preset,
          ...QUALITY_TEXTS[preset],
          recommendation: preset === DEFAULT_QUALITY ? "gera kokybė už mažiau pinigų" : null,
        }))}
        value={hasOwnTiers ? null : (quality ?? DEFAULT_QUALITY)}
        onChange={(id) => {
          const preset = QUALITY_PRESETS.find((each) => each === id);
          if (preset) choose(preset);
        }}
      />
      {hasOwnTiers && (
        <p className="text-sm text-muted-foreground">
          Dabar galioja jūsų parinktos pakopos iš „Išplėstiniai“. Pasirinkus kokybę, ji pakeis jas.
        </p>
      )}
    </SettingsBlock>
  );
};
