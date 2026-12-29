import type { Settings, AiSetup } from "@/features/settings/setting-store";
import { isFreeModel } from "@/features/costs/prices";
import { embedding } from "@/features/local/models";
import type { ProviderId } from "@/shared/providers";
import { INTERNAL_KINDS, type JobKind } from "@/shared/statuses";
import type { Route, Tier } from "./route";

/** The local model holds the request and the answer together in this many tokens. */
export const LOCAL_CONTEXT_TOKENS = 8192;
export const internal = (kind: JobKind) => INTERNAL_KINDS.some((k) => k === kind);
export const defaults: Record<JobKind, [Tier, number, string]> = {
  embeddings: ["local", 512, "Panašumui pakanka trumpų skaitinių vektorių."],
  glossary: ["local", 768, "Terminai renkami tik vidiniam kontekstui."],
  title: ["local", 128, "Trumpa žyma skirta vidinei paieškai."],
  summary: ["local", 512, "Santrauka naudojama tik kaip kontekstas."],
  duplicate: ["local", 256, "Lyginamos jau žinomos temos."],
  topics: ["local", 256, "Temų žymos lieka vidinės."],
  "image-description": ["local", 768, "Vaizdo faktai bus naudojami pakartotinai."],
  "pre-check": ["local", 768, "Ieškoma tik galimų neatitikimų."],
  "idea-reply": ["cheap", 1536, "Trumpam atsakymui pakanka aptarimo konteksto."],
  "question-reply": ["cheap", 1280, "Atsakymas skirtas vienam klausimui."],
  suggestion: ["cheap", 640, "Sprendimo pasiūlymą dar peržiūrėsite."],
  "idea-discussion": ["main", 2048, "Idėjos vertinimui reikia išsamios analizės."],
  "question-batch": [
    "main",
    3072,
    "Vienu kartu sudaromas skirtingų, dar neaptartų klausimų rinkinys.",
  ],
  "question-generation": ["main", 1536, "Klausimas turi atsižvelgti į visas aptartas temas."],
  consistency: ["main", 3072, "Galutinė patikra apima visus sprendimus."],
  "export-regeneration": ["main", 3072, "Prieš eksportą tikrinamas visas tekstas."],
  "precise-description": ["main", 8192, "Reikia tiksliai sujungti sprendimus ir išimtis."],
  analysis: ["main", 6144, "Vertinamos įgyvendinimo sąlygos ir rizikos."],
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
  deviceModel && kind === "embeddings" ? embedding : deviceModel;

export function modelsFor(settings: Settings, local: string | null) {
  const { providerId, modelId: main } = settings;
  const cheap =
    (providerId && (settings.cheapModels[providerId] || cheapDefault[providerId])) || main;
  return { main, cheap, local: local ?? "" };
}

/** Why no local model can do this kind of job, or null when one can. */
export const localKindBlocker = (kind: JobKind): string | null =>
  defaults[kind][1] >= LOCAL_CONTEXT_TOKENS ? reasons.context : null;

/** Why the local model of this device cannot do a job, or null when it can. */
export const localBlocker = (kind: JobKind, local: string | null): string | null => {
  return local ? localKindBlocker(kind) : reasons.gpu;
};

const isSearchKind = (kind: JobKind) => kind === "analysis" || kind === "idea-discussion";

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
  let tier = override ?? settings.policy[kind] ?? defaults[kind][0];
  if (!override) {
    const blocker = tier === "local" ? localBlocker(kind, local) : null;
    if (blocker) {
      why.push(blocker);
      tier = "cheap";
    }
    const canSearch = setup?.capabilities.webSearch && !isFreeModel(models.main);
    if (tier === "cheap" && isSearchKind(kind) && canSearch) {
      why.push(reasons.search);
      tier = "main";
    }
  }
  return {
    tier,
    models,
    language: internal(kind) ? "en" : settings.answerLanguage,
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
    : defaults[kind][2]);
