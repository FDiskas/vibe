import type { Settings, AiSetup } from "@/features/settings/setting-store";
import type { ProviderId } from "@/shared/providers";
import { INTERNAL_KINDS, type JobKind } from "@/shared/statuses";

export const TIERS = ["local", "cheap", "main"] as const;
export type Tier = (typeof TIERS)[number];
export const tiers = { local: "Lokalus", cheap: "Pigus", main: "Pagrindinis" };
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
  lt: "Reikia lietuviško atsakymo",
  search: "Reikia paieškos internete",
  context: "Viršyta vietinio modelio konteksto riba",
  schema: "Netinkama atsakymo struktūra",
  confidence: "Žemas patikimumas",
  gpu: "WebGPU neprieinamas",
  vision: "Reikia vaizdų palaikymo",
};
export interface Route {
  tier: Tier;
  models: Record<Tier, string>;
  provider: ProviderId | null;
  language: "lt" | "en";
  reasons: string[];
  estimate: number | null;
}
export function modelsFor(settings: Settings, local: string | null) {
  const { providerId, modelId: main } = settings;
  const cheap =
    (providerId && (settings.cheapModels[providerId] || cheapDefault[providerId])) || main;
  return { main, cheap, local: local ?? "" };
}

export const routeJob = (
  kind: JobKind,
  settings: Settings,
  setup: AiSetup | null,
  local: string | null,
  override?: Tier,
): Route => {
  let tier = override ?? settings.policy[kind] ?? defaults[kind][0];
  const language = internal(kind) ? "en" : settings.answerLanguage;
  const why: string[] = [];
  if (tier === "local" && (!local || language === "lt")) {
    why.push(!local ? reasons.gpu : reasons.lt);
    tier = "cheap";
  }
  if (tier === "local" && defaults[kind][1] >= 8192) {
    tier = "cheap";
    why.push(reasons.context);
  }
  if (
    (kind === "analysis" || kind === "idea-discussion") &&
    setup?.capabilities.webSearch &&
    tier !== "main"
  ) {
    why.push(reasons.search);
    tier = "main";
  }
  return {
    tier,
    models: modelsFor(settings, local),
    language,
    provider: settings.providerId,
    reasons: why,
    estimate: null,
  };
};
export const explain = (kind: JobKind, settings: Settings, auto: Route) =>
  auto.reasons.join(" · ") ||
  (settings.policy[kind] && settings.policy[kind] !== defaults[kind][0]
    ? "Pakopa parinkta pagal jūsų DI nustatymus."
    : defaults[kind][2]);
