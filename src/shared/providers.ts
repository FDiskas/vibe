/** Official AI client programs that run on the app server with the owner's own subscription login. */
export const CLIENT_PROVIDER_IDS = ["claude-code", "codex", "antigravity"] as const;
export type ClientProviderId = (typeof CLIENT_PROVIDER_IDS)[number];

export const PROVIDER_IDS = [
  ...CLIENT_PROVIDER_IDS,
  "openrouter",
  "anthropic",
  "openai",
  "gemini",
  "custom",
] as const;
export type ProviderId = (typeof PROVIDER_IDS)[number];
export type KeyProviderId = Exclude<ProviderId, ClientProviderId>;

export const isClientProvider = (provider: ProviderId): provider is ClientProviderId =>
  CLIENT_PROVIDER_IDS.some((id) => id === provider);

export interface ModelCapabilities {
  readonly webSearch: boolean;
  readonly structuredOutput: boolean;
  readonly vision: boolean;
}

export interface ProviderInfo {
  readonly label: string;
  readonly defaultModel: string;
  readonly keyUrl: string | null;
  readonly supportsOAuth: boolean;
  /** Login command for AI clients that the owner runs once on the server. */
  readonly loginCommand: string | null;
  readonly needsBaseUrl: boolean;
}

/** The single source of truth for what each provider offers. */
export const PROVIDERS: Record<ProviderId, ProviderInfo> = {
  "claude-code": {
    label: "Claude prenumerata",
    defaultModel: "opus",
    keyUrl: null,
    supportsOAuth: false,
    loginCommand: "claude auth login",
    needsBaseUrl: false,
  },
  codex: {
    label: "ChatGPT prenumerata",
    defaultModel: "",
    keyUrl: null,
    supportsOAuth: false,
    loginCommand: "codex login --device-auth",
    needsBaseUrl: false,
  },
  antigravity: {
    label: "Gemini prenumerata",
    defaultModel: "",
    keyUrl: null,
    supportsOAuth: false,
    loginCommand: "agy login --no-browser",
    needsBaseUrl: false,
  },
  openai: {
    label: "OpenAI",
    defaultModel: "gpt-6.3-astra",
    keyUrl: "https://platform.openai.com/api-keys",
    supportsOAuth: false,
    loginCommand: null,
    needsBaseUrl: false,
  },
  anthropic: {
    label: "Anthropic",
    defaultModel: "claude-opus-5-6",
    keyUrl: "https://platform.claude.com/settings/keys",
    supportsOAuth: false,
    loginCommand: null,
    needsBaseUrl: false,
  },
  gemini: {
    label: "Google Gemini",
    defaultModel: "gemini-3.8-flash",
    keyUrl: "https://aistudio.google.com/apikey",
    supportsOAuth: false,
    loginCommand: null,
    needsBaseUrl: false,
  },
  openrouter: {
    label: "OpenRouter",
    defaultModel: "anthropic/claude-opus-5.6",
    keyUrl: "https://openrouter.ai/settings/keys",
    supportsOAuth: true,
    loginCommand: null,
    needsBaseUrl: false,
  },
  custom: {
    label: "Suderinamas su OpenAI",
    defaultModel: "",
    keyUrl: null,
    supportsOAuth: false,
    loginCommand: null,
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
    case "claude-code":
    case "codex":
    case "antigravity":
      return { ...ALL_CAPABILITIES, vision: false };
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
