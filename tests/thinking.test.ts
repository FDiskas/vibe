import { describe, expect, test } from "bun:test";
import type { CompletionRequest } from "@/features/ai/ai-request";
import { buildPost } from "@/features/ai/providers/build-post";
import { completeRequest } from "@/features/ai/providers/completion";
import { NO_THINKING_CONTROL, outputCap, thinkingControl } from "@/features/ai/providers/thinking";
import { JOB_LIMITS } from "@/features/routing/job-limits";
import type { ProviderId } from "@/shared/providers";
import { withFakeProvider } from "./fake-provider";

const buildRequest = (
  provider: ProviderId,
  model: string,
  changes: Partial<CompletionRequest> = {},
): CompletionRequest => ({
  credential: { provider, secret: "fake", baseUrl: "http://localhost/v1" },
  model,
  capabilities: { webSearch: false, structuredOutput: true, vision: false },
  maxTokens: 1000,
  thinkingBudget: 1536,
  system: "system",
  user: "user",
  images: [],
  webSearch: false,
  output: { name: "answer", schema: { type: "object" } },
  ...changes,
});

describe("each provider gets the budget in its own words", () => {
  test.each<[ProviderId, string, number, object, number]>([
    ["gemini", "gemini-4-neon", 1536, { thinkingConfig: { thinkingLevel: "LOW" } }, 1536],
    ["gemini", "gemini-4-neon", 4096, { thinkingConfig: { thinkingLevel: "MEDIUM" } }, 4096],
    ["gemini", "gemini-3.1-flash-lite", 0, { thinkingConfig: { thinkingLevel: "MINIMAL" } }, 1024],
    ["gemini", "gemini-2.5-flash", 1536, { thinkingConfig: { thinkingBudget: 1536 } }, 1536],
    ["gemini", "gemini-2.5-flash", 0, { thinkingConfig: { thinkingBudget: 0 } }, 0],
    ["gemini", "gemini-2.5-pro", 0, { thinkingConfig: { thinkingBudget: 128 } }, 128],
    ["openai", "gpt-5.4-mini", 0, { reasoning: { effort: "none" } }, 0],
    ["openai", "gpt-6.3-astra", 0, { reasoning: { effort: "low" } }, 1024],
    ["openai", "gpt-6.3-astra", 8192, { reasoning: { effort: "medium" } }, 8192],
    [
      "anthropic",
      "claude-haiku-4-5",
      1536,
      { thinking: { type: "enabled", budget_tokens: 1536 } },
      1536,
    ],
    ["anthropic", "claude-haiku-4-5", 512, {}, 0],
    [
      "anthropic",
      "claude-opus-5-6",
      1536,
      { thinking: { type: "adaptive" }, output_config: { effort: "low" } },
      1536,
    ],
    ["openrouter", "maker/model", 512, { reasoning: { max_tokens: 1024 } }, 1024],
    ["custom", "model", 4096, { reasoning_effort: "medium" }, 4096],
  ])("%s %s with %d", (provider, model, thinkingBudget, fields, reserve) => {
    const request = buildRequest(provider, model, { thinkingBudget });
    expect(thinkingControl(request)).toMatchObject({ fields, reserve });
    expect(outputCap(request)).toBe(1000 + reserve);
  });
  test("a model that does not think gets no control, and the log says so", () => {
    expect(thinkingControl(buildRequest("openai", "gpt-4.1"))).toEqual({
      fields: {},
      label: NO_THINKING_CONTROL,
      reserve: 0,
    });
  });
});

test("the budgets of the jobs stay inside the agreed ranges", () => {
  const budgets = Object.fromEntries(
    Object.entries(JOB_LIMITS).map(([kind, { thinking }]) => [kind, thinking]),
  );
  expect(budgets["question-generation"]).toBeWithin(1024, 2049);
  expect(budgets).toMatchObject({
    "idea-discussion": 1024,
    suggestion: 1024,
    consistency: 4096,
    "precise-description": 4096,
    analysis: 8192,
  });
  expect(Math.max(budgets.glossary!, budgets.summary!)).toBeLessThanOrEqual(512);
});

const refusal = (message: string) => Response.json({ error: { message } }, { status: 400 });

describe("a model that refuses the thinking control", () => {
  const answer = { choices: [{ finish_reason: "stop", message: { content: "{}" } }] };
  const request = buildRequest("custom", "model");

  test("gets the request once more without it, and the output cap stays", async () => {
    const { posts, result } = await withFakeProvider(
      [refusal("Unknown parameter: reasoning_effort"), answer],
      () => completeRequest(request),
    );
    expect(posts.map(({ body }) => body.reasoning_effort)).toEqual(["low", undefined]);
    expect(posts.map(({ body }) => body.max_tokens)).toEqual([2536, 2536]);
    expect(result).toMatchObject({ value: { thinkingLabel: expect.stringContaining("atmetė") } });
  });
  test("another refusal is not sent again", async () => {
    const { posts, result } = await withFakeProvider([refusal("Invalid image")], () =>
      completeRequest(request),
    );
    expect([posts.length, result.status]).toEqual([1, "rejected"]);
  });
});

test("Claude gets its effort and its answer format in one object", () => {
  expect(buildPost(buildRequest("anthropic", "claude-opus-5-6")).body.output_config).toEqual({
    effort: "low",
    format: { type: "json_schema", schema: { type: "object" } },
  });
});
