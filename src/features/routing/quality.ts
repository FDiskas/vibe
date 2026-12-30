import type { JobKind } from "@/shared/statuses";
import type { Tier } from "./route";

export const QUALITY_PRESETS = ["fast", "balanced", "best"] as const;
export type QualityPreset = (typeof QUALITY_PRESETS)[number];

export const DEFAULT_QUALITY: QualityPreset = "balanced";

export const QUALITY_TEXTS: Record<
  QualityPreset,
  { readonly label: string; readonly detail: string }
> = {
  fast: { label: "Greita", detail: "Pigiausia ir greičiausia. Atsakymai paprastesni" },
  balanced: { label: "Subalansuota", detail: "Stipresnis modelis dirba tik ten, kur to reikia" },
  best: { label: "Geriausia", detail: "Visur stipriausias modelis. Lėčiau ir brangiau" },
};

/** What a mistake would cost the user most, so even the fast preset does not save on it. */
const NEEDS_MAIN: ReadonlySet<JobKind> = new Set(["precise-description", "consistency"]);

/** The tier of a job for a preset. Local work stays local, because it is free. */
export const tierOfPreset = (preset: QualityPreset, kind: JobKind, usual: Tier): Tier => {
  if (usual === "local" || preset === "balanced") return usual;
  if (preset === "best") return "main";
  return NEEDS_MAIN.has(kind) ? usual : "cheap";
};
