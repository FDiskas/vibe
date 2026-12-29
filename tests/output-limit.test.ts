import { test, expect } from "bun:test";
import { z } from "zod";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { createJobAsk } from "@/features/jobs/job-ai";
import { OutputLimitError } from "@/features/ai/output-limit";
import { Reasons } from "@/features/costs/cost-view";
import type { Call } from "@/features/costs/ledger";
import { buildJob } from "./builders";

const nemotron = "nvidia/nemotron-3.5-super-vl:free";
const thinking = {
  choices: [{ finish_reason: "length", message: { content: null } }],
  usage: {
    prompt_tokens: 4858,
    prompt_tokens_details: { cached_tokens: 4336 },
    completion_tokens: 3072,
    completion_tokens_details: { reasoning_tokens: 3072 },
    cost: 0,
  },
};
const done = {
  choices: [
    { finish_reason: "stop", message: { content: '{"conflicts":[],"affectedLabels":[]}' } },
  ],
  usage: { prompt_tokens: 4871, completion_tokens: 12, cost: 0 },
};

function scenario(replies: object[], model = nemotron) {
  const calls: Call[] = [];
  const posts: { max_tokens: number; reasoning?: object }[] = [];
  const job = buildJob();
  const ask = createJobAsk({
    jobId: job.id,
    ideaTitle: "Example",
    owner: "test",
    secrets: [],
    ideaId: job.ideaId!,
    kind: "consistency",
    signal: new AbortController().signal,
    setup: {
      credential: { provider: "openrouter", secret: "fake", baseUrl: null },
      model,
      language: "lt",
      capabilities: { vision: false, webSearch: false, structuredOutput: true },
    },
    route: {
      provider: "openrouter",
      models: { local: "", cheap: model, main: model },
      tier: "main",
      reasons: [],
      estimate: 0,
      language: "lt",
    },
    rates: {},
    onUsage: (usage) => calls.splice(0, calls.length, ...usage.calls),
  });
  const run = async () => {
    const original = globalThis.fetch;
    const cacheDescriptor = Object.getOwnPropertyDescriptor(globalThis, "caches");
    const files = new Map<string, Response>();
    const cache = {
      match: async (key: string) => files.get(key)?.clone(),
      put: async (key: string, response: Response) => {
        files.set(key, response);
      },
    };
    Object.defineProperty(globalThis, "caches", {
      configurable: true,
      value: { ...cache, open: async () => cache },
    });
    globalThis.fetch = Object.assign(async (_url: unknown, init?: RequestInit) => {
      posts.push(JSON.parse(String(init?.body)));
      return Response.json(replies[posts.length - 1]);
    }, original);
    try {
      return await ask({
        name: "consistency_check",
        instructions: "Find conflicts.",
        context: "Example",
        schema: z.object({ conflicts: z.array(z.string()), affectedLabels: z.array(z.string()) }),
      });
    } finally {
      globalThis.fetch = original;
      if (cacheDescriptor) Object.defineProperty(globalThis, "caches", cacheDescriptor);
      else Reflect.deleteProperty(globalThis, "caches");
    }
  };
  return { run, posts, calls };
}

test("Nemotron keeps the consistency cap, then retries once without reasoning and logs both calls", async () => {
  const { run, posts, calls } = scenario([thinking, done]);
  expect(await run()).toEqual({ conflicts: [], affectedLabels: [] });
  expect(posts.map((p) => p.max_tokens)).toEqual([3072, 3072]);
  expect(posts.map((p) => p.reasoning)).toEqual([{ max_tokens: 1024 }, { enabled: false }]);
  expect(calls).toHaveLength(2);
  expect(calls[0]).toMatchObject({
    cost: 0,
    usage: { input: 4858, cached: 4336, output: 3072, reasoning: 3072 },
  });
  const badge = renderToStaticMarkup(
    createElement(Reasons, { job: buildJob({ callsJson: JSON.stringify(calls) }) }),
  );
  expect(badge).toContain("Pakartota");
  expect(badge).toContain("mąstymui");
  expect(badge).not.toContain("Pakopa pakeista");
});

test("reasoning-only usage is detected even if finish_reason is missing", async () => {
  const empty = { ...thinking, choices: [{ message: { content: "" } }] };
  const { run, posts, calls } = scenario([empty, empty]);
  await expect(run()).rejects.toThrow(OutputLimitError);
  expect(posts).toHaveLength(2);
  expect(calls).toHaveLength(2);
});

test("a truncated answer on another main model stops without resending the same request", async () => {
  const { run, posts, calls } = scenario(
    [{ choices: [{ finish_reason: "length", message: { content: '{"conflicts":[' } }] }],
    "other/model",
  );
  await expect(run()).rejects.toThrow("nebaigė atsakymo");
  expect(posts).toHaveLength(1);
  expect(posts[0]?.reasoning).toBeUndefined();
  expect(calls).toHaveLength(1);
});
