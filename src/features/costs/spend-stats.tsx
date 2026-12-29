import { useNow } from "@/lib/use-now";
import { Input } from "@/components/ui/input";
import { useEvolu } from "@/db/evolu";
import { useAllRows } from "@/db/queries";
import { SettingsBlock } from "@/features/settings/settings-block";
import { saveSettings, useSettings } from "@/features/settings/setting-store";
import { callsOf, sum, euro, totalOf, accuracy, type Call } from "./ledger";

function Split({ name, groups }: { name: string; groups: Map<string, Call[]> }) {
  return (
    <div>
      <h3 className="mb-1 text-xs text-muted-foreground">{name}</h3>
      <dl className="divide-y text-sm tabular-nums">
        {[...groups].map(([key, calls]) => (
          <div key={key} className="flex justify-between gap-2 py-1">
            <dt>{key}</dt>
            <dd>
              {euro(sum(calls))}
              {calls.some((c) => c.cost === null) ? " + ?" : ""}
            </dd>
          </div>
        ))}
      </dl>
    </div>
  );
}
export function SpendStats() {
  const db = useEvolu();
  const jobs = useAllRows("jobLog");
  const { budget } = useSettings();
  const calls = jobs.flatMap(callsOf);
  const month = new Date(useNow(false)).toISOString().slice(0, 7);
  const months = Map.groupBy(calls, (c) => c.at.slice(0, 7));
  const spent = sum(months.get(month) ?? []);
  const { mean, count } = accuracy(jobs);
  return (
    <SettingsBlock title="Visų idėjų DI išlaidos">
      <p className="text-2xl font-semibold tabular-nums">{totalOf(jobs)}</p>
      <p className="text-xs text-muted-foreground">
        Skaičiuojama iš darbų žurnalo. „?“ žymi nežinomus tarifus arba trūkstamus naudojimo
        duomenis. Papildomi paieškos mokesčiai gali būti neįtraukti.
      </p>
      <label htmlFor="budget" className="grid gap-1 text-sm">
        Mėnesio biudžetas (€) · 0 išjungia įspėjimą
        <Input
          id="budget"
          type="number"
          step="any"
          min="0"
          defaultValue={budget}
          onBlur={(e) => {
            if (e.target.validity.valid) saveSettings(db, { budget: Number(e.target.value) });
          }}
        />
      </label>
      {budget > 0 && (
        <div className="grid gap-1 text-sm">
          <progress className="w-full accent-primary" max={budget} value={spent} />
          {euro(spent)} iš {euro(budget)}
          {spent >= 0.8 * budget && (
            <p role="alert" className="rounded-md bg-warning p-2 text-warning-foreground">
              Išnaudota {Math.round((100 * spent) / budget)} % mėnesio biudžeto.
            </p>
          )}
        </div>
      )}
      <Split name="Pagal tiekėją" groups={Map.groupBy(calls, (c) => c.provider)} />
      <Split name="Pagal mėnesį (UTC)" groups={months} />
      <p className="text-sm">
        Vidutinė absoliuti prognozės paklaida ·{" "}
        {mean === null ? "dar nėra duomenų" : euro(mean) + " (" + count + ")"}
      </p>
    </SettingsBlock>
  );
}
