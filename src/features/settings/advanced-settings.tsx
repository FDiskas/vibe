import { ChevronDownIcon } from "lucide-react";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { Button } from "@/components/ui/button";
import { AutomationSettings } from "@/features/automation/automation-settings";
import { DebugLog } from "@/features/debug-log/debug-log";
import { ModelSettings } from "@/features/local/model-settings";
import { PolicySettings } from "@/features/routing/policy-settings";
import { LOCAL_KEYS } from "@/lib/local-keys";
import { useLocalValue, writeLocal } from "@/lib/local-store";
import { LanguageSettings } from "./language-settings";
import { CapabilitySettings, PriceSettings } from "./model-extras";
import { SettingsColumn, SettingsGrid } from "./settings-block";

/** Everything that works well without a choice. This device remembers if it is open. */
export const AdvancedSettings = () => {
  const isOpen = useLocalValue(LOCAL_KEYS.advancedSettings) !== null;
  return (
    <Collapsible
      open={isOpen}
      onOpenChange={(open) => writeLocal(LOCAL_KEYS.advancedSettings, open ? "1" : null)}
      className="mt-4"
    >
      <CollapsibleTrigger asChild>
        <Button variant="outline" className="group">
          <ChevronDownIcon className="transition-transform group-data-[state=open]:rotate-180" />
          Išplėstiniai
        </Button>
      </CollapsibleTrigger>
      <CollapsibleContent className="pt-4" data-testid="advanced-settings">
        <SettingsGrid>
          <SettingsColumn>
            <LanguageSettings />
            <CapabilitySettings />
            <PriceSettings />
          </SettingsColumn>
          <SettingsColumn>
            <ModelSettings />
          </SettingsColumn>
          <PolicySettings />
          <AutomationSettings />
          <DebugLog />
        </SettingsGrid>
      </CollapsibleContent>
    </Collapsible>
  );
};
