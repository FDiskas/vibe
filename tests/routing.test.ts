import { newTopics } from "@/features/questions/batch-job";
import { describe, test, expect } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";
import { createElement } from "react";
import { Reasons } from "@/features/costs/cost-view";
import { readSettings } from "@/features/settings/setting-store";
import { routeJob, reasons, tierAbove } from "@/features/routing/policy";
import { isLocalRetryUsed, type Tier } from "@/features/routing/route";
import { isSpendLimit } from "@/features/jobs/quota";
import { modelFetch } from "@/features/local/model-fetch";
import { buildJob, buildQuestion } from "./builders";
import { rankVectors, related } from "@/features/routing/context";

const settings = { ...readSettings([]), providerId: "openai" as const, modelId: "gpt-6.3-astra" };
const badgeAfter = (failedTier: Tier) =>
  renderToStaticMarkup(
    createElement(Reasons, {
      job: buildJob({
        routeJson: JSON.stringify({ tier: "cheap", repair: { tier: failedTier } }),
        callsJson: JSON.stringify([
          { model: "test", tier: "cheap", cost: 0, at: "", reason: reasons.schema },
        ]),
      }),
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
    expect(routeJob("technology", settings, null, "Qwen").tier).toBe("main");
    expect(routeJob("technology", settings, null, "Qwen", "local").tier).toBe("local");
    expect(
      routeJob("summary", { ...settings, policy: { summary: "main" } }, null, "Qwen").tier,
    ).toBe("main");
  });
  test("the tier that the user picks stays, also for a Lithuanian answer", () => {
    expect(routeJob("idea-reply", settings, null, "Qwen", "local")).toMatchObject({
      tier: "local",
      language: "lt",
      reasons: [],
    });
  });
  test("a job that a local model cannot hold names the API before the click", () => {
    const policy = { "precise-description": "local" as const };
    expect(routeJob("precise-description", { ...settings, policy }, null, "Qwen")).toMatchObject({
      tier: "cheap",
      reasons: [reasons.context],
    });
  });
  test("the paid tier above a local one follows the automatic choice", () => {
    expect(tierAbove("local", "local")).toBe("cheap");
    expect(tierAbove("local", "main")).toBe("main");
    expect(tierAbove("cheap", "cheap")).toBe("main");
    expect(tierAbove("main", "main")).toBeNull();
  });
  test("the badge of a corrected job says if the tier changed", () => {
    expect(badgeAfter("local")).toContain("Pakopa pakeista");
    expect(badgeAfter("cheap")).toContain("Pakartota");
  });
  test("quota is distinct from a short-lived rate limit", () => {
    expect(isSpendLimit("HTTP 429", "too many requests")).toBeFalse();
    expect(isSpendLimit("HTTP 402", "Please top up")).toBeTrue();
    expect(isSpendLimit("HTTP 429", "insufficient_quota")).toBeTrue();
  });
});
test("ranked decisions", () => {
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

const failed = (errorName: string, route: object = {}) =>
  buildJob({
    status: "failed",
    errorName,
    routeJson: JSON.stringify({ tier: "local", models: { local: "small" }, ...route }),
  });

describe("the local retry after a rejected answer", () => {
  const followUp = { tier: "local", reason: "", correction: "x", withoutReasoning: false };

  test("is offered once", () => {
    expect(isLocalRetryUsed(failed("InvalidAiAnswerError"), "small")).toBeFalse();
    const repaired = failed("InvalidAiAnswerError", { repair: followUp });
    expect(isLocalRetryUsed(repaired, "small")).toBeTrue();
    expect(isLocalRetryUsed(failed("RepeatedFailureError"), "small")).toBeTrue();
  });
  test("is offered again for another model, and after an error of the device", () => {
    expect(isLocalRetryUsed(failed("RepeatedFailureError"), "large")).toBeFalse();
    expect(isLocalRetryUsed(failed("LocalModelError", { repair: followUp }), "small")).toBeFalse();
  });
});
