import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useEvolu } from "@/db/evolu";
import { CollapsibleBlock } from "@/features/settings/settings-block";
import { saveSettings, useSettings } from "@/features/settings/setting-store";
import { cheapDefault } from "./policy";
import { PolicyTable } from "./policy-table";

export const PolicySettings = () => {
  const db = useEvolu();
  const settings = useSettings();
  const { cheapModels, providerId, modelId } = settings;
  return (
    <CollapsibleBlock
      title="Modelis kiekvienam darbui"
      summary="Pakopa ir paleidimas kiekvienam darbui"
      info="Pakopa čia svarbesnė už pasirinktą kokybę. Darbas pakopos pats nekeičia. Jei atsakymas nepavyksta, darbas sustoja. Kitą pakopą jis naudoja tik jums patvirtinus."
    >
      {providerId && (
        <label htmlFor="cheap-model" className="grid max-w-md gap-1 text-sm">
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
      <Button
        variant="outline"
        className="justify-self-start"
        onClick={() => saveSettings(db, { policy: {}, triggers: {} })}
      >
        Atkurti numatytuosius
      </Button>
    </CollapsibleBlock>
  );
};
