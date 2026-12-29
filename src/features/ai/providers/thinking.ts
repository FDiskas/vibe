import type { CompletionRequest } from "../ai-request";

/** How one provider and model take the thinking budget of a job. */
export interface ThinkingControl {
  /** Goes into the request body, or into `generationConfig` for Gemini. */
  readonly fields: Readonly<Record<string, object | string>>;
  /** What the job log shows, for example "thinkingLevel: low". */
  readonly label: string;
  /** Tokens to add to the output cap, because thoughts count towards it. */
  readonly reserve: number;
}

type Effort = "low" | "medium" | "high";
type ThinkingRequest = Pick<CompletionRequest, "credential" | "model" | "thinkingBudget">;

/** Room for a model that thinks a little even when it is asked not to. */
const ALWAYS_ON_RESERVE = 1024;
const LOW_EFFORT_BUDGET = 2048;
const MEDIUM_EFFORT_BUDGET = 8192;
/** Anthropic refuses a smaller budget, so a smaller one means no thinking. */
const ANTHROPIC_MIN_BUDGET = 1024;
const GEMINI_PRO_MIN_BUDGET = 128;
const GEMINI_LITE_MIN_BUDGET = 512;
export const NO_THINKING_CONTROL = "nėra valdiklio";
const OFF = "išjungta";

const effortFor = (budget: number): Effort => {
  if (budget <= LOW_EFFORT_BUDGET) return "low";
  return budget <= MEDIUM_EFFORT_BUDGET ? "medium" : "high";
};

const reserveFor = (budget: number): number => Math.max(budget, ALWAYS_ON_RESERVE);

const none: ThinkingControl = { fields: {}, label: NO_THINKING_CONTROL, reserve: 0 };

const openAi = (model: string, budget: number): ThinkingControl => {
  if (!/^(?:gpt-(?:[5-9]|\d\d)|o\d)/.test(model)) return none;
  // GPT-6 and the first reasoning models refuse "none".
  const effort = budget === 0 && /^gpt-5\.\d/.test(model) ? "none" : effortFor(budget);
  return {
    fields: { reasoning: { effort } },
    label: `reasoning.effort: ${effort}`,
    reserve: effort === "none" ? 0 : reserveFor(budget),
  };
};

const CLAUDE_VERSION = /^claude-[a-z]+-(\d+)(?:-(\d{1,2}))?(?!\d)/;

const anthropic = (model: string, budget: number): ThinkingControl => {
  if (model.startsWith("claude-3")) return none;
  const [, major = "5", minor = "0"] = CLAUDE_VERSION.exec(model) ?? [];
  const version = Number(major) + Number(minor) / 10;
  const isOff = version < 5 && budget < ANTHROPIC_MIN_BUDGET;
  if (isOff) return { ...none, label: OFF };
  if (version < 4.6) {
    return {
      fields: { thinking: { type: "enabled", budget_tokens: budget } },
      label: `budget_tokens: ${budget}`,
      reserve: budget,
    };
  }
  const effort = effortFor(budget);
  return {
    fields: { thinking: { type: "adaptive" }, output_config: { effort } },
    label: `output_config.effort: ${effort}`,
    reserve: reserveFor(budget),
  };
};

const GEMINI_WITH_LEVELS = /^gemini-(?:[3-9]|\d\d|helium)/;
const GEMINI_WITH_MINIMAL = /^gemini-(?:helium|3[\d.]*-flash-lite|3(?:\.[1-6])?-flash)/;

const geminiMinimumBudget = (model: string): number => {
  if (model.includes("pro")) return GEMINI_PRO_MIN_BUDGET;
  return model.includes("lite") ? GEMINI_LITE_MIN_BUDGET : 0;
};

const gemini = (model: string, budget: number): ThinkingControl => {
  if (GEMINI_WITH_LEVELS.test(model)) {
    const level = budget === 0 && GEMINI_WITH_MINIMAL.test(model) ? "minimal" : effortFor(budget);
    return {
      fields: { thinkingConfig: { thinkingLevel: level.toUpperCase() } },
      label: `thinkingLevel: ${level}`,
      reserve: reserveFor(budget),
    };
  }
  if (!model.startsWith("gemini-2.5")) return none;
  const canTurnOff = !model.includes("pro");
  const thinkingBudget =
    budget === 0 && canTurnOff ? 0 : Math.max(budget, geminiMinimumBudget(model));
  return {
    fields: { thinkingConfig: { thinkingBudget } },
    label: `thinkingBudget: ${thinkingBudget}`,
    reserve: thinkingBudget,
  };
};

const NEMOTRON = /^nvidia\/nemotron-3\.5-super-vl(?::.*)?$/i;

/** OpenRouter turns the budget into an effort for models that have no budget of their own. */
const openRouter = (model: string, budget: number): ThinkingControl => {
  if (budget > 0) {
    const tokens = Math.max(budget, ANTHROPIC_MIN_BUDGET);
    return {
      fields: { reasoning: { max_tokens: tokens } },
      label: `reasoning.max_tokens: ${tokens}`,
      reserve: tokens,
    };
  }
  // Other models can require reasoning and refuse a request that switches it off.
  if (NEMOTRON.test(model))
    return { fields: { reasoning: { enabled: false } }, label: OFF, reserve: 0 };
  return {
    fields: { reasoning: { effort: "minimal" } },
    label: "reasoning.effort: minimal",
    reserve: 2 * ALWAYS_ON_RESERVE,
  };
};

const custom = (budget: number): ThinkingControl => {
  const effort = effortFor(budget);
  return {
    fields: { reasoning_effort: effort },
    label: `reasoning_effort: ${effort}`,
    reserve: reserveFor(budget),
  };
};

/** Maps the thinking budget of a job to what its provider and model understand. */
export const thinkingControl = ({
  credential: { provider },
  model,
  thinkingBudget: budget,
}: ThinkingRequest): ThinkingControl => {
  switch (provider) {
    case "openai":
      return openAi(model, budget);
    case "anthropic":
      return anthropic(model, budget);
    case "gemini":
      return gemini(model, budget);
    case "openrouter":
      return openRouter(model, budget);
    case "custom":
      return custom(budget);
  }
};

/** What the provider may generate in total: the thoughts together with the visible answer. */
export const outputCap = (
  request: ThinkingRequest & Pick<CompletionRequest, "maxTokens">,
): number => request.maxTokens + thinkingControl(request).reserve;
