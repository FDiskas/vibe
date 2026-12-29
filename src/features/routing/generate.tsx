import { useNow } from "@/lib/use-now";
import { useState } from "react";
import { SparklesIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { InfoTip } from "@/components/info-tip";
import type { IdeaId } from "@/db/schema";
import { useAllRows } from "@/db/queries";
import { useAiSetup, useSettings } from "@/features/settings/setting-store";
import { useRequestJob } from "@/features/ai/use-request-job";
import { euro, recentEstimate } from "@/features/costs/ledger";
import { charge, rateKey } from "@/features/costs/prices";
import { embedding, models } from "@/features/local/models";
import { useDevice, installed } from "@/features/local/runtime";
import { navigate, settingsPath } from "@/app/router";
import { notifyInfo } from "@/lib/notify";
import type { JobKind } from "@/shared/statuses";
import { routeJob, defaults, explain, tiers, TIERS, type Tier } from "./policy";

interface Props {
  kind: JobKind;
  ideaId: IdeaId;
  targetId?: string | null;
  label: string;
  disabled?: boolean;
  primary?: boolean;
}
export function Generate({ kind, ideaId, targetId = null, label, disabled, primary }: Props) {
  const [override, set] = useState<Tier | "auto">("auto");
  const request = useRequestJob();
  const settings = useSettings();
  const setup = useAiSetup();
  const device = useDevice();
  const local = device.model && kind === "embeddings" ? embedding : device.model;
  const auto = routeJob(kind, settings, setup, local);
  const route = override === "auto" ? auto : routeJob(kind, settings, setup, local, override);
  const { tier, provider } = route;
  const model = route.models[tier];
  const recent = recentEstimate(useAllRows("jobLog"), kind, tier);
  const now = useNow(false);
  const estimate =
    recent ??
    (provider
      ? charge(
          provider,
          model,
          new Date(now).toISOString().slice(0, 10),
          { input: 1500, cached: 0, output: Math.min(600, defaults[kind][1]) },
          settings.rates[rateKey(provider, model)],
        ).cost
      : null);
  const checking =
    device.reason.startsWith("Tikrinama") &&
    (override === "local" ||
      (override === "auto" && (settings.policy[kind] ?? defaults[kind][0]) === "local"));
  const run = async () => {
    if (tier === "local" && !(await installed(model))) {
      notifyInfo("Pirmiausia atsisiųskite " + models[model]?.name, {
        description: "Apie " + models[model]?.mb + " MB. Be sutikimo modelis nebus siunčiamas.",
        action: { label: "Nustatyti", onClick: () => navigate(settingsPath("ai")) },
      });
      return;
    }
    set("auto");
    await request({ kind, ideaId, targetId, route: { ...route, estimate } });
  };
  const title = tiers[tier] + " " + (models[model]?.name ?? (model || "· pasirinkite modelį"));
  const price =
    estimate === 0 ? "0 €" : estimate === null ? "kaina nežinoma" : "apie " + euro(estimate);
  return (
    <div className="grid min-w-0 max-w-full grid-cols-[minmax(0,auto)_auto_auto] items-center justify-start gap-1">
      <Button
        type="button"
        disabled={disabled || checking}
        onClick={run}
        variant={primary ? "default" : "outline"}
        className="h-auto min-h-11 min-w-0 max-w-full shrink justify-start text-left whitespace-normal"
      >
        <SparklesIcon aria-hidden />
        <span className="min-w-0 [overflow-wrap:anywhere]">
          {label}
          <span className="block text-xs font-normal tabular-nums opacity-85">
            {checking
              ? device.reason
              : (override === "auto" ? "Auto: " : "") + title + " · " + price}
          </span>
        </span>
      </Button>
      <select
        title={override === "auto" ? "Auto" : tiers[override]}
        aria-label={label + " · pakopa vienam kartui"}
        value={override}
        onChange={(event) => set(event.target.value as Tier | "auto")}
        className="h-11 w-20 sm:w-32 rounded-md border bg-background px-2 text-sm text-foreground"
      >
        <option value="auto">Auto</option>
        {TIERS.map((t) => (
          <option key={t} value={t} disabled={t === "local" && !local}>
            {tiers[t]}
          </option>
        ))}
      </select>
      <InfoTip text={explain(kind, settings, auto) + (local ? "" : " " + device.reason)} />
      {tier === "local" && setup && (
        <small className="col-span-3 text-muted-foreground">
          Jei reikės pakartoti, bus naudojamas mokamas API.
        </small>
      )}
      {route.reasons.length > 0 && (
        <small className="col-span-3 text-muted-foreground">{route.reasons.join(" · ")}</small>
      )}
    </div>
  );
}
