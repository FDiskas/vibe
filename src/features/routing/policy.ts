import type { Settings, AiSetup } from "@/features/settings/setting-store";
import { isFreeModel } from "@/features/costs/prices";
import { embeddingModel } from "@/features/local/curated-models";
import { findModel } from "@/features/local/known-models";
import { LOCAL_CONTEXT_TOKENS, usableContext } from "@/features/local/local-model";
import type { ProviderId } from "@/shared/providers";
import { INTERNAL_KINDS, type JobKind } from "@/shared/statuses";
import { JOB_LIMITS } from "./job-limits";
import { DEFAULT_QUALITY, tierOfPreset } from "./quality";
import type { Route, Tier } from "./route";

export const internal = (kind: JobKind) => INTERNAL_KINDS.some((k) => k === kind);
export const defaults: Record<JobKind, [Tier, string]> = {
  embeddings: ["local", "Panašumui pakanka trumpų skaitinių vektorių."],
  glossary: ["local", "Terminai renkami tik vidiniam kontekstui."],
  title: ["local", "Trumpam pavadinimui pakanka mažo modelio."],
  summary: ["local", "Santrauka naudojama tik kaip kontekstas."],
  duplicate: ["local", "Lyginamos jau žinomos temos."],
  topics: ["local", "Temų žymos lieka vidinės."],
  "image-description": ["local", "Vaizdo faktai bus naudojami pakartotinai."],
  "pre-check": ["local", "Ieškoma tik galimų neatitikimų."],
  "idea-reply": ["cheap", "Trumpam atsakymui pakanka aptarimo konteksto."],
  "question-reply": ["cheap", "Atsakymas skirtas vienam klausimui."],
  suggestion: ["cheap", "Sprendimo pasiūlymą dar peržiūrėsite."],
  "idea-discussion": ["main", "Idėjos vertinimui reikia išsamios analizės."],
  "question-batch": ["main", "Vienu kartu sudaromas skirtingų, dar neaptartų klausimų rinkinys."],
  "question-generation": ["main", "Klausimas turi atsižvelgti į visas aptartas temas."],
  consistency: ["main", "Galutinė patikra apima visus sprendimus."],
  "wording-drift": ["main", "Lyginama viso aprašymo ir visų sprendimų reikšmė."],
  "export-regeneration": ["main", "Prieš eksportą tikrinamas visas tekstas."],
  "precise-description": ["main", "Reikia tiksliai sujungti sprendimus ir išimtis."],
  analysis: ["main", "Vertinamos įgyvendinimo sąlygos, technologijos ir rizikos."],
  technology: ["main", "Technologijas vėliau pakeisti sunku, todėl reikia tikslaus palyginimo."],
};
export const cheapDefault: Record<ProviderId, string> = {
  openai: "gpt-5.4-mini",
  anthropic: "claude-haiku-5-5",
  gemini: "gemini-3.1-flash-lite",
  openrouter: "anthropic/claude-haiku-5.5",
  custom: "",
};
export const reasons = {
  search: "Reikia paieškos internete",
  context: "Viršyta vietinio modelio konteksto riba",
  schema: "Netinkama atsakymo struktūra",
  confidence: "Žemas patikimumas",
  gpu: "WebGPU neprieinamas",
  vision: "Reikia vaizdų palaikymo",
};
/** The embeddings have a small model of their own. */
export const localModelFor = (kind: JobKind, deviceModel: string | null): string | null =>
  deviceModel && kind === "embeddings" ? embeddingModel.id : deviceModel;

export function modelsFor(settings: Settings, local: string | null) {
  const { providerId, modelId: main } = settings;
  const cheap =
    (providerId && (settings.cheapModels[providerId] || cheapDefault[providerId])) || main;
  return { main, cheap, local: local ?? "" };
}

/** Why no local model can do this kind of job, or null when one can. */
export const localKindBlocker = (kind: JobKind): string | null =>
  JOB_LIMITS[kind].answer >= LOCAL_CONTEXT_TOKENS ? reasons.context : null;

/** Why the local model of this device cannot do a job, or null when it can. */
export const localBlocker = (kind: JobKind, local: string | null): string | null => {
  if (!local) return reasons.gpu;
  const model = findModel(local);
  if (!model || kind === "embeddings") return localKindBlocker(kind);
  if (kind === "image-description" && !model.vision) return reasons.vision;
  return JOB_LIMITS[kind].answer >= usableContext(model) ? reasons.context : null;
};

/** The matrix of the advanced settings wins over the preset. */
export const usualTier = (
  kind: JobKind,
  { policy, quality }: Pick<Settings, "policy" | "quality">,
): Tier => policy[kind] ?? tierOfPreset(quality ?? DEFAULT_QUALITY, kind, defaults[kind][0]);

const SEARCH_KINDS: ReadonlySet<JobKind> = new Set(["analysis", "technology", "idea-discussion"]);

/**
 * Chooses the tier before the click, so the button can name it. A tier that the user picks
 * for one run always stays as it is.
 */
export const routeJob = (
  kind: JobKind,
  settings: Settings,
  setup: AiSetup | null,
  local: string | null,
  override?: Tier,
): Route => {
  const models = modelsFor(settings, local);
  const why: string[] = [];
  let tier = override ?? usualTier(kind, settings);
  if (!override) {
    const blocker = tier === "local" ? localBlocker(kind, local) : null;
    if (blocker) {
      why.push(blocker);
      tier = "cheap";
    }
    const canSearch = setup?.capabilities.webSearch && !isFreeModel(models.main);
    if (tier === "cheap" && SEARCH_KINDS.has(kind) && canSearch) {
      why.push(reasons.search);
      tier = "main";
    }
  }
  return {
    tier,
    models,
    // The user reads the title, although a small model writes it.
    language: internal(kind) && kind !== "title" ? "en" : settings.answerLanguage,
    provider: settings.providerId,
    reasons: why,
    estimate: null,
  };
};

/** The paid tier to offer after a failed attempt, or null when there is no stronger one. */
export const tierAbove = (tier: Tier, automaticTier: Tier): Tier | null => {
  if (tier === "local") return automaticTier === "local" ? "cheap" : automaticTier;
  return tier === "cheap" ? "main" : null;
};
export const explain = (kind: JobKind, settings: Settings, auto: Route) =>
  auto.reasons.join(" · ") ||
  (settings.policy[kind] && settings.policy[kind] !== defaults[kind][0]
    ? "Pakopa parinkta pagal jūsų DI nustatymus."
    : defaults[kind][1]);
