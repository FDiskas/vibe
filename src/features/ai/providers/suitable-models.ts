import type { ProviderId } from "@/shared/providers";
import type { ModelListing } from "../ai-request";

/** Models that make or read media instead of answering in text. Their names are all we know. */
const MEDIA_MODEL =
  /(?<![a-z])(?:audio|realtime|images?|imagen|tts|transcribe|embed(?:dings?)?|whisper|dall-e|veo|lyria|sora|speech|live|moderation|video|music)(?![a-z])/i;

const SPECIAL_MODELS: Partial<Record<ProviderId, RegExp>> = {
  openai: /instruct|search|^o1-(?:mini|preview)|^o3-mini/,
  gemini: /^(?!gemini-)|robotics|computer-use/,
};

const SNAPSHOT_DATE = /-\d{4}-\d{2}-\d{2}$/;

/** The app always needs text, exact answer formats and images. */
const isSuitable = (provider: ProviderId, { id, capabilities }: ModelListing): boolean => {
  if (MEDIA_MODEL.test(id) || SPECIAL_MODELS[provider]?.test(id)) return false;
  // A custom service does not tell what its models can do, so the user decides.
  return provider === "custom" || (capabilities.structuredOutput && capabilities.vision);
};

/** One entry for each name: the shortest id, because longer ones name a version of the same model. */
const withoutDuplicates = (models: ReadonlyArray<ModelListing>): ModelListing[] => {
  const shortestIds = new Map<string, string>();
  for (const { id, label } of models) {
    const name = label.toLowerCase();
    const known = shortestIds.get(name);
    if (known === undefined || id.length < known.length) shortestIds.set(name, id);
  }
  const kept = new Set(shortestIds.values());
  return models.filter(({ id }, index) => {
    const alias = id.replace(SNAPSHOT_DATE, "");
    const isRepeated = models.findIndex((model) => model.id === id) !== index;
    return kept.has(id) && !isRepeated && (alias === id || !kept.has(alias));
  });
};

/** The models of a provider that can do the work of the app, each one once. */
export const suitableModels = (
  provider: ProviderId,
  models: ReadonlyArray<ModelListing>,
): ModelListing[] => withoutDuplicates(models.filter((model) => isSuitable(provider, model)));
