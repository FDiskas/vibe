import { afterEach, beforeEach, describe, expect, spyOn, test, type Mock } from "bun:test";
import { z } from "zod";
import { FIRST_ATTEMPT, InvalidAiAnswerError, runAiTask } from "@/features/ai/run-ai-task";
import type { Call } from "@/features/costs/ledger";
import { append } from "@/features/debug-log/store";
import { upgradeEntry, type DebugEntry } from "@/features/debug-log/entry";
import { createJobAsk } from "@/features/jobs/job-ai";
import { reasons } from "@/features/routing/policy";
import type { FollowUp, Tier } from "@/features/routing/route";
import { asId, buildJob, NO_PRICING } from "./builders";
import { useMemoryStorage } from "./memory-storage";

const task = {
  name: "unit",
  schema: z.object({ notes: z.array(z.string()) }),
  instructions: "",
  context: "",
};
const GOOD = '{"notes":["ok"]}';

const runWith = async (tier: Tier, answers: string[], repeatsForFree = false) => {
  const attempts: Tier[] = [];
  const followUps: FollowUp[] = [];
  const result = await runAiTask(
    task,
    { ...FIRST_ATTEMPT, tier },
    {
      repeatsForFree,
      onFollowUp: (next) => followUps.push(next),
      complete: async (attempt) => {
        attempts.push(attempt.tier);
        return { text: answers[attempts.length - 1] ?? "" };
      },
    },
  ).catch((error: unknown) => error);
  return { result, attempts, followUps };
};

describe("one click is one request", () => {
  test.each([
    ["local", "invalid", reasons.schema],
    ["local", '{"confidence":0.2,"notes":[]}', reasons.confidence],
    ["cheap", "invalid", reasons.schema],
    ["main", "invalid", reasons.schema],
  ] as const)(
    "a bad %s answer %s stops and leaves the choice to the user",
    async (tier, bad, why) => {
      const { result, attempts, followUps } = await runWith(tier, [bad, GOOD]);
      expect(result).toBeInstanceOf(InvalidAiAnswerError);
      expect(attempts).toEqual([tier]);
      expect(followUps).toMatchObject([{ tier, reason: why }]);
    },
  );
  test("a free model repeats once, with the same tier", async () => {
    expect((await runWith("main", ["invalid", GOOD], true)).attempts).toEqual(["main", "main"]);
    expect((await runWith("main", ["invalid", "invalid", GOOD], true)).attempts).toHaveLength(2);
  });
});

describe("a failing local model", () => {
  useMemoryStorage();
  let fetchSpy: Mock<typeof fetch>;
  const cachesBefore = Object.getOwnPropertyDescriptor(globalThis, "caches");
  beforeEach(() => {
    fetchSpy = spyOn(globalThis, "fetch");
    // No cache holds a model, so the worker refuses to start.
    const empty = { match: async () => undefined, put: async () => undefined };
    Object.defineProperty(globalThis, "caches", {
      configurable: true,
      value: { ...empty, open: async () => empty },
    });
  });
  afterEach(() => {
    fetchSpy.mockRestore();
    if (cachesBefore) Object.defineProperty(globalThis, "caches", cachesBefore);
    else Reflect.deleteProperty(globalThis, "caches");
  });

  test("sends nothing to the API although a key is set, and logs one 0 € call", async () => {
    const calls: Call[] = [];
    const ask = createJobAsk({
      jobId: buildJob().id,
      ideaId: asId("idea-1"),
      ideaTitle: "Example",
      owner: "test",
      secrets: [],
      kind: "summary",
      signal: new AbortController().signal,
      setup: {
        credential: { provider: "openai", secret: "fake", baseUrl: null },
        model: "gpt-6.3-astra",
        language: "lt",
        capabilities: { vision: true, webSearch: true, structuredOutput: true },
      },
      route: {
        provider: "openai",
        models: {
          local: "onnx-community/Qwen3.5-4B-ONNX-OPT",
          cheap: "gpt-5.4-mini",
          main: "gpt-6.3-astra",
        },
        tier: "local",
        reasons: [],
        estimate: 0,
        language: "en",
      },
      pricing: NO_PRICING,
      onUsage: (usage) => calls.splice(0, calls.length, ...usage.calls),
    });
    await expect(ask(task)).rejects.toThrow("Pirmiausia atsisiųskite modelį");
    expect(fetchSpy).not.toHaveBeenCalled();
    expect(calls).toMatchObject([{ tier: "local", provider: "local", cost: 0 }]);
  });
});

const entry = (index: number) =>
  ({ id: `call-${index}`, at: `2026-01-01T10:00:${10 + index}.000Z` }) as DebugEntry;

describe("debug log", () => {
  test("keeps the last 10 of 11 calls and drops the oldest", () => {
    let entries: DebugEntry[] = [];
    for (let index = 1; index <= 11; index += 1) entries = append(entries, entry(index));
    expect(entries.map(({ id }) => id)).toEqual(
      [11, 10, 9, 8, 7, 6, 5, 4, 3, 2].map((index) => `call-${index}`),
    );
  });
  test("reads entries that an older version saved", () => {
    const { status, nextReason } = upgradeEntry({
      ...entry(1),
      status: "escalated",
      escalationReason: "old",
    });
    expect({ status, nextReason }).toEqual({ status: "repeated", nextReason: "old" });
  });
});
