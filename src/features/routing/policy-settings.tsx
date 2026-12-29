import { useNow } from "@/lib/use-now";
import { useEvolu } from "@/db/evolu";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { JOB_KINDS } from "@/shared/statuses";
import { JOB_KIND_LABELS } from "@/features/jobs/job-view";
import { SettingsBlock } from "@/features/settings/settings-block";
import { saveSettings, useSettings } from "@/features/settings/setting-store";
import { getPrice, eurPerDollar, rateKey, type Rates } from "@/features/costs/prices";
import { cheapDefault, TIERS, tiers, defaults } from "./policy";

function RatesEditor({ model }: { model: string }) {
  const db = useEvolu();
  const { providerId, rates } = useSettings();
  const now = useNow(false);
  if (!providerId || !model) return null;
  const id = rateKey(providerId, model);
  const listed =
    providerId === "custom" ? null : getPrice(model, new Date(now).toISOString().slice(0, 10));
  const values = rates[id] ?? listed?.rates.map((n) => Number((n * eurPerDollar).toFixed(6)));
  return (
    <form
      className="grid gap-2"
      onSubmit={(event) => {
        event.preventDefault();
        const data = new FormData(event.currentTarget);
        const next = [0, 1, 2].map((i) => Number(data.get(String(i)))) as Rates;
        saveSettings(db, { rates: { ...rates, [id]: next } });
      }}
    >
      <p className="text-sm break-all">{model}</p>
      <div className="grid grid-cols-3 gap-1">
        {["Įvestis", "Talpykla", "Išvestis"].map((label, i) => (
          <label className="min-w-0 text-xs" key={label}>
            {label}
            <Input
              name={String(i)}
              required
              type="number"
              min="0"
              step="any"
              defaultValue={values?.[i]}
            />
          </label>
        ))}
      </div>
      <Button variant="outline">Išsaugoti tarifus</Button>
    </form>
  );
}

export function PolicySettings() {
  const db = useEvolu();
  const { policy, cheapModels, providerId, modelId } = useSettings();
  const cheap = providerId ? cheapModels[providerId] || cheapDefault[providerId] || modelId : "";
  return (
    <SettingsBlock title="Automatinis modelių parinkimas">
      <p className="text-sm text-muted-foreground">
        DI paleidžiate patys. Lietuvišką tekstą rengia API. Nepatikimą atsakymą gali perimti
        aukštesnė mokama pakopa.
      </p>
      {providerId && (
        <label htmlFor="cheap-model" className="grid gap-1 text-sm">
          Pigus API modelis
          <Input
            id="cheap-model"
            key={providerId}
            placeholder={cheapDefault[providerId] || modelId}
            defaultValue={cheapModels[providerId]}
            onBlur={(e) =>
              saveSettings(db, {
                cheapModels: { ...cheapModels, [providerId]: e.target.value.trim() },
              })
            }
          />
        </label>
      )}
      <div className="divide-y text-xs">
        <div className="grid grid-cols-[minmax(0,1fr)_repeat(3,19%)] items-end py-2 text-center font-medium">
          <span className="text-left">Darbas</span>
          {TIERS.map((t) => (
            <span key={t} className="[overflow-wrap:anywhere]">
              {tiers[t]}
            </span>
          ))}
        </div>
        {JOB_KINDS.map((kind) => (
          <div key={kind} className="grid grid-cols-[minmax(0,1fr)_repeat(3,19%)] items-center">
            <span className="pr-1 [overflow-wrap:anywhere]">{JOB_KIND_LABELS[kind].name}</span>
            {TIERS.map((t) => (
              <label
                key={t}
                className="grid min-h-11 cursor-pointer place-items-center has-checked:bg-primary/10"
              >
                <input
                  className="size-4 accent-primary"
                  type="radio"
                  name={kind}
                  aria-label={JOB_KIND_LABELS[kind].name + " · " + tiers[t]}
                  checked={(policy[kind] ?? defaults[kind][0]) === t}
                  onChange={() => saveSettings(db, { policy: { ...policy, [kind]: t } })}
                />
              </label>
            ))}
          </div>
        ))}
      </div>
      <Button variant="outline" onClick={() => saveSettings(db, { policy: {} })}>
        Atkurti numatytąsias pakopas
      </Button>
      {modelId && (
        <details>
          <summary className="cursor-pointer text-sm">Tarifai · € už milijoną žetonų</summary>
          <p className="my-2 text-xs text-muted-foreground">
            1 USD = 0,90 €. Įrašyti tarifai taikomi tik naujiems darbams. Pirmas įvertis remiasi 1
            500 įvesties ir iki 600 išvesties žetonų. Vėliau naudojamas paskutinių 20 užklausų
            vidurkis.
          </p>
          <div className="grid gap-4">
            {[...new Set([modelId, cheap])].map((model) => (
              <RatesEditor key={providerId + model} model={model} />
            ))}
          </div>
        </details>
      )}
    </SettingsBlock>
  );
}
