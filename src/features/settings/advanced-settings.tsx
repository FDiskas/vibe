import { ChevronDownIcon } from "lucide-react";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { Button } from "@/components/ui/button";
import { BackgroundSettings } from "@/features/automation/background-settings";
import { SpendStats } from "@/features/costs/spend-stats";
import { DebugLog } from "@/features/debug-log/debug-log";
import { DownloadedModels } from "@/features/local/downloaded-models";
import { ModelSettings } from "@/features/local/model-settings";
import { PolicySettings } from "@/features/routing/policy-settings";
import { LOCAL_KEYS } from "@/lib/local-keys";
import { useLocalValue, writeLocal } from "@/lib/local-store";
import { AiUsageBlock } from "@/features/stats/ai-usage-block";
import { IdeaInternals } from "./idea-internals";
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
            <DownloadedModels />
            <SpendStats />
          </SettingsColumn>
          <PolicySettings />
          <BackgroundSettings />
          <IdeaInternals />
          <DebugLog />
          <AiUsageBlock />
        </SettingsGrid>
      </CollapsibleContent>
    </Collapsible>
  );
};
