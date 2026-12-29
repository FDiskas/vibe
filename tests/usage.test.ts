import { describe, expect, test } from "bun:test";
import type { CompletionRequest } from "@/features/ai/ai-request";
import { executeCall } from "@/features/ai/execute-call";
import { reportedUsage } from "@/features/ai/providers/usage";
import { askProvider } from "@/features/ai/ask-provider";
import { stripSignatures } from "@/features/ai/strip-signatures";
import { costOfJobs } from "@/features/costs/ledger";
import { describeTokens } from "@/features/costs/token-text";
import { makeEntry, upgradeEntry } from "@/features/debug-log/entry";
import { buildJob, NO_PRICING } from "./builders";
import { withFakeProvider } from "./fake-provider";
import recorded from "./fixtures/gemini-without-prompt-count.json";

/**
 * The total and the thoughts are the numbers of the real call. Its log did not hold the size of
 * the answer, so that count, the text and the signature are made up.
 */
const { totalTokenCount, thoughtsTokenCount, candidatesTokenCount } = recorded.usageMetadata;
const INPUT = totalTokenCount - thoughtsTokenCount - candidatesTokenCount;
const SIGNATURE = recorded.candidates[0]!.content.parts[0]!.thoughtSignature;

const request: CompletionRequest = {
  credential: { provider: "gemini", secret: "fake", baseUrl: null },
  model: "gemini-3.8-flash",
  capabilities: { webSearch: false, structuredOutput: true, vision: false },
  maxTokens: 1536,
  thinkingBudget: 1536,
  system: "system",
  user: "user",
  images: [],
  webSearch: false,
  output: { name: "next_question", schema: { type: "object" } },
};
const runCall = async (reply: object, changes: Partial<CompletionRequest> = {}) => {
  const { result } = await withFakeProvider([reply], () =>
    executeCall(
      { ...request, ...changes },
      {
        tier: "main",
        pricing: NO_PRICING,
        signal: new AbortController().signal,
      },
    ),
  );
  if (result.status === "rejected") throw result.reason;
  return result.value;
};

describe("a call without the prompt token count", () => {
  test("gets its input from the total, marked as derived, and the right cost", async () => {
    const { call } = await runCall(recorded);
    expect(call.usage).toMatchObject({
      input: 2864,
      inputDerived: true,
      output: thoughtsTokenCount + candidatesTokenCount,
      reasoning: thoughtsTokenCount,
    });
    const usd = (INPUT * 0.75 + (thoughtsTokenCount + candidatesTokenCount) * 3.75) / 1e6;
    expect(call.version).toStartWith("USD/2026-12-01");
    expect(call.cost).toBeCloseTo(usd * 0.9, 9);
  });
  test("shows the derived input and the thoughts apart from the answer", async () => {
    const { call } = await runCall(recorded);
    const text = describeTokens(call.usage!).replace(/\s/g, " ");
    expect(text).toContain("įvestis 2 864 (išvestinė)");
    expect(text).toContain("atsakymas 412");
    expect(text).toContain("mąstymas 6 985");
  });
  test("logs the budget, the control and the cap", async () => {
    const { call } = await runCall(recorded);
    expect(call.thinking).toEqual({ budget: 1536, control: "thinkingLevel: low", outputCap: 3072 });
  });
});

describe("incomplete usage", () => {
  test.each<[string, object, object | undefined]>([
    [
      "a reported 0",
      {
        promptTokenCount: 0,
        candidatesTokenCount: 10,
        thoughtsTokenCount: 5,
        totalTokenCount: 100,
      },
      { input: 85, inputDerived: true, output: 15 },
    ],
    [
      "no answer count",
      { promptTokenCount: 60, thoughtsTokenCount: 5, totalTokenCount: 100 },
      { input: 60, output: 40 },
    ],
    ["no total", { candidatesTokenCount: 10, thoughtsTokenCount: 5 }, undefined],
    ["a total that is too small", { candidatesTokenCount: 10, totalTokenCount: 10 }, undefined],
  ])("%s", (_, raw, expected) => {
    const usage = reportedUsage("gemini", raw);
    if (expected) expect(usage).toMatchObject(expected);
    else expect(usage).toBeUndefined();
  });
  test("other providers derive the input too", () => {
    expect(reportedUsage("custom", { completion_tokens: 30, total_tokens: 100 })).toMatchObject({
      input: 70,
      inputDerived: true,
    });
  });
  test("a call with unknown usage adds an unknown price, not a silent 0", async () => {
    const { usageMetadata: _, ...withoutUsage } = recorded;
    const { call } = await runCall(withoutUsage);
    expect(call.usage).toBeUndefined();
    const job = buildJob({ status: "done", callsJson: JSON.stringify([call]) });
    expect(costOfJobs([job], 0.9)).toEqual({ known: 0, unknown: 1 });
  });
});

describe("thought signatures", () => {
  test("never leave the provider adapter", async () => {
    const { result } = await withFakeProvider([recorded], () =>
      askProvider(request, new AbortController().signal),
    );
    const kept = JSON.stringify(result);
    expect(kept).not.toContain(SIGNATURE);
    expect(kept).toContain(`[parašas, ${SIGNATURE.length} simb.]`);
  });
  test("are not in the call of the job log or in the debug entry", async () => {
    const data = await runCall(recorded);
    const context = { ideaId: null, ideaTitle: "", jobKind: "question-generation" } as const;
    const outcome = { status: "success", validation: "valid" } as const;
    const entry = makeEntry(context, request, data, outcome, []);
    expect(JSON.stringify([data, entry])).not.toContain(SIGNATURE);
    expect(entry).toMatchObject({
      prompt: { schemaSentAs: "structured-output", maxTokens: 1536, thinkingBudget: 1536 },
      thinking: { control: "thinkingLevel: low" },
    });
  });
  test("disappear from an entry of an older version when it is read", async () => {
    const data = await runCall(recorded);
    const context = { ideaId: null, ideaTitle: "", jobKind: "question-generation" } as const;
    const outcome = { status: "success", validation: "valid" } as const;
    const old = {
      ...makeEntry(context, request, data, outcome, []),
      rawResponse: JSON.stringify(recorded),
    };
    expect(upgradeEntry(old).rawResponse).not.toContain(SIGNATURE);
  });
  test.each([
    ["Claude", { content: [{ type: "thinking", signature: "opaque-blob" }] }],
    ["Claude, hidden", { content: [{ type: "redacted_thinking", data: "opaque-blob" }] }],
    ["OpenAI", { output: [{ type: "reasoning", encrypted_content: "opaque-blob" }] }],
  ])("of %s are removed as well", (_, body) => {
    expect(stripSignatures(JSON.stringify(body))).not.toContain("opaque-blob");
  });
  test("other text stays exactly as it came", () => {
    const raw = '{ "text": "signature: abc" }';
    expect([stripSignatures(raw), stripSignatures("not JSON")]).toEqual([raw, "not JSON"]);
  });
});
