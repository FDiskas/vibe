import { newTopics } from "@/features/questions/batch-job";
import { describe, test, expect } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";
import { createElement } from "react";
import { z } from "zod";
import { runAiTask } from "@/features/ai/run-ai-task";
import { Reasons } from "@/features/costs/cost-view";
import { readSettings } from "@/features/settings/setting-store";
import { routeJob, reasons, type Tier } from "@/features/routing/policy";
import { isSpendLimit } from "@/features/jobs/quota";
import { modelFetch } from "@/features/local/model-fetch";
import { selectModel } from "@/features/local/models";
import { buildJob, buildQuestion } from "./builders";
import { rankVectors, related } from "@/features/routing/context";

const settings = { ...readSettings([]), providerId: "openai" as const, modelId: "gpt-6.3-astra" };
const task = {
  name: "unit",
  schema: z.object({ notes: z.array(z.string()) }),
  instructions: "",
  context: "",
};
const good = '{"notes":["ok"]}';
const badge = (reason: string) =>
  renderToStaticMarkup(
    createElement(Reasons, {
      job: buildJob({ callsJson: JSON.stringify([{ model: "test", cost: 0, at: "", reason }]) }),
    }),
  );
describe("one-click routing", () => {
  test("default table, one-off override and no GPU", () => {
    expect(routeJob("summary", settings, null, "Qwen").tier).toBe("local");
    expect(routeJob("summary", settings, null, null)).toMatchObject({
      tier: "cheap",
      reasons: [reasons.gpu],
    });
    expect(routeJob("idea-reply", settings, null, "Qwen").tier).toBe("cheap");
    expect(routeJob("analysis", settings, null, "Qwen", "cheap").tier).toBe("cheap");
    expect(routeJob("analysis", settings, null, "Qwen").tier).toBe("main");
    expect(
      routeJob("summary", { ...settings, policy: { summary: "main" } }, null, "Qwen").tier,
    ).toBe("main");
  });
  test("local Lithuanian output escalates before inference", () => {
    const route = routeJob("idea-reply", settings, null, "Qwen", "local");
    expect(route.tier).toBe("cheap");
    expect(badge(route.reasons[0]!)).toContain(reasons.lt);
  });
  test.each([
    ["invalid", reasons.schema],
    ['{"confidence":0.2,"notes":[]}', reasons.confidence],
  ])("local answer %s escalates with badge", async (first, why) => {
    const attempts: Tier[] = [];
    const result = await runAiTask(task, "local", async ({ tier, reason }) => {
      attempts.push(tier);
      if (tier === "cheap") expect(badge(reason)).toContain(why);
      return { text: tier === "local" ? first : good };
    });
    expect(result.notes).toEqual(["ok"]);
    expect(attempts).toEqual(["local", "cheap"]);
  });
  test("context overflow and one paid retry at most", async () => {
    const attempts: Tier[] = [];
    await expect(
      runAiTask(task, "local", async ({ tier, reason }) => {
        attempts.push(tier);
        if (tier === "local") throw new Error("LOCAL_CONTEXT");
        if (tier === "cheap") expect(reason).toBe(reasons.context);
        return { text: "{}" };
      }),
    ).rejects.toThrow();
    expect(attempts).toEqual(["local", "cheap", "main"]);
  });
  test("quota is distinct from a short-lived rate limit", () => {
    expect(isSpendLimit("HTTP 429", "too many requests")).toBeFalse();
    expect(isSpendLimit("HTTP 402", "Please top up")).toBeTrue();
    expect(isSpendLimit("HTTP 429", "insufficient_quota")).toBeTrue();
  });
});
test("device choice and ranked decisions", () => {
  expect(selectModel(false, 8, 12, 3e9)).toContain("4B");
  expect(selectModel(true, 8, 8, 3e9)).toContain("2B");
  expect(selectModel(true, 4, 4, 3e9)).toContain("0.8B");
  expect(
    rankVectors([
      [1, 0],
      [0, 1],
      [1, 0],
    ]),
  ).toEqual([1, 0]);
  const choices = [buildQuestion({ title: "billing" }), buildQuestion({ title: "members" })];
  expect(related(choices, "billing")).toEqual([choices[0]!]);
});
test("one-byte metadata probes never replace real files, offline hits need no fetch", async () => {
  const original = globalThis.fetch;
  const files = new Map<string, Response>();
  const cache = {
    match: async (k: string) => files.get(k)?.clone(),
    put: async (k: string, v: Response) => {
      files.set(k, v);
    },
  } as unknown as Cache;
  const url = "https://huggingface.co/test/resolve/main/config.json";
  let requests = 0;
  try {
    globalThis.fetch = Object.assign(async () => {
      requests++;
      return requests === 1 ? new Response("{", { status: 206 }) : Response.json({ ok: true });
    }, original);
    const load = modelFetch("test", cache, true, () => {});
    await load(url, { headers: { Range: "bytes=0-0" } });
    expect(files.size).toBe(0);
    expect(await (await load(url)).json()).toEqual({ ok: true });
    const offline = modelFetch("test", cache, false, () => {});
    expect(await (await offline(url)).json()).toEqual({ ok: true });
    expect((await offline(url + "x")).status).toBe(404);
    expect(requests).toBe(2);
  } finally {
    globalThis.fetch = original;
  }
});

test("question sets reject covered topics and duplicates within the same result", () => {
  expect(
    newTopics([{ title: "Kas gali rezervuoti?" }], [{ title: "Kas gali rezervuoti?" }]),
  ).toBeTruthy();
  expect(
    newTopics([], [{ title: "Kas gali rezervuoti?" }, { title: "KAS GALI REZERVUOTI?" }]),
  ).toBeTruthy();
  expect(newTopics([], [{ title: "Kiek laiko galioja?" }])).toBeNull();
});
