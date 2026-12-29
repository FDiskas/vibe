export const PROVIDER_IDS = ["openrouter", "anthropic", "openai", "gemini", "custom"] as const;
export type ProviderId = (typeof PROVIDER_IDS)[number];

export interface ModelCapabilities {
  readonly webSearch: boolean;
  readonly structuredOutput: boolean;
  readonly vision: boolean;
}

export interface ProviderInfo {
  readonly label: string;
  readonly defaultModel: string;
  /** The page where the user creates a key. */
  readonly keyUrl: string | null;
  /** How the app gets a key: by itself from OpenRouter, or pasted by the user. */
  readonly signIn: "openrouter" | "key";
  readonly needsBaseUrl: boolean;
}

/** The single source of truth for what each provider offers. */
export const PROVIDERS: Record<ProviderId, ProviderInfo> = {
  openai: {
    label: "OpenAI",
    defaultModel: "gpt-6.3-astra",
    keyUrl: "https://platform.openai.com/api-keys",
    signIn: "key",
    needsBaseUrl: false,
  },
  anthropic: {
    label: "Anthropic",
    defaultModel: "claude-opus-5-6",
    keyUrl: "https://platform.claude.com/settings/keys",
    signIn: "key",
    needsBaseUrl: false,
  },
  gemini: {
    label: "Google Gemini",
    defaultModel: "gemini-3.8-flash",
    keyUrl: "https://aistudio.google.com/apikey",
    signIn: "key",
    needsBaseUrl: false,
  },
  openrouter: {
    label: "OpenRouter",
    defaultModel: "anthropic/claude-opus-5.6",
    keyUrl: "https://openrouter.ai/settings/keys",
    signIn: "openrouter",
    needsBaseUrl: false,
  },
  custom: {
    label: "Suderinamas su OpenAI",
    defaultModel: "",
    keyUrl: null,
    signIn: "key",
    needsBaseUrl: true,
  },
};

const ALL_CAPABILITIES: ModelCapabilities = {
  webSearch: true,
  structuredOutput: true,
  vision: true,
};
const NO_CAPABILITIES: ModelCapabilities = {
  webSearch: false,
  structuredOutput: false,
  vision: false,
};

/** Gemini combines search with structured output only from the third generation. */
const GEMINI_WITH_TOOLS = /^gemini-(?:[3-9]|helium)/;
const OPENAI_LEGACY = /^(?:gpt-3|gpt-4(?!\.1|o)|o1-mini)/;

/** What a model can do when the provider's model list does not say. */
export const defaultCapabilities = (provider: ProviderId, model: string): ModelCapabilities => {
  switch (provider) {
    case "anthropic":
      return ALL_CAPABILITIES;
    case "openai":
      return OPENAI_LEGACY.test(model) ? NO_CAPABILITIES : ALL_CAPABILITIES;
    case "gemini":
      return { ...ALL_CAPABILITIES, webSearch: GEMINI_WITH_TOOLS.test(model) };
    case "openrouter":
      return { ...NO_CAPABILITIES, webSearch: true };
    case "custom":
      return NO_CAPABILITIES;
  }
};
