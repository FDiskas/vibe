import { MonitorIcon, MoonIcon, SunIcon } from "lucide-react";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { useEvolu } from "@/db/evolu";
import { saveSettings, useSettings, type Theme } from "./setting-store";
import { SettingsBlock } from "./settings-block";

const THEME_OPTIONS = [
  { value: "light", label: "Šviesi", icon: SunIcon },
  { value: "dark", label: "Tamsi", icon: MoonIcon },
  { value: "system", label: "Sistemos", icon: MonitorIcon },
] as const;

export const AppearanceTab = () => {
  const db = useEvolu();
  const { theme } = useSettings();
  return (
    <SettingsBlock title="Tema">
      <ToggleGroup
        type="single"
        variant="outline"
        value={theme}
        aria-label="Tema"
        onValueChange={(value) => value && saveSettings(db, { theme: value as Theme })}
      >
        {THEME_OPTIONS.map(({ value, label, icon: Icon }) => (
          <ToggleGroupItem key={value} value={value} className="px-3">
            <Icon />
            {label}
          </ToggleGroupItem>
        ))}
      </ToggleGroup>
    </SettingsBlock>
  );
};
