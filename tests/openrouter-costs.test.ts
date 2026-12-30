import { describe, expect, test } from "bun:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import type { JobLog } from "@/db/rows";
import type { CompletionRequest } from "@/features/ai/ai-request";
import { executeCall } from "@/features/ai/execute-call";
import { summarizeCards } from "@/features/board/card-summary";
import { charge, type Pricing } from "@/features/costs/charge";
import { CallCosts, IdeaCosts } from "@/features/costs/cost-view";
import { describePrice, estimateAccuracy, estimateCost } from "@/features/costs/estimate";
import { chooseRate, parseEcbRate } from "@/features/costs/exchange-rate";
import { costOfJobs, dollarsOfJobs, totalOf } from "@/features/costs/ledger";
import { snapshotAt, toSnapshots, type PriceSnapshot } from "@/features/costs/price-snapshot";
import { nextQuote, recordPrice } from "@/features/costs/price-snapshot-store";
import { loadPricing } from "@/features/costs/pricing";
import { parseCatalog } from "@/features/openrouter/catalog";
import { offersInForce, parseOffers } from "@/features/openrouter/offers";
import { DAY_MS } from "@/lib/refresh";
import { JOB_LIMITS } from "@/features/routing/job-limits";
import { routeJob } from "@/features/routing/policy";
import { readSettings } from "@/features/settings/setting-store";
import { buildJob, NO_PRICING } from "./builders";
import { withFakeProvider } from "./fake-provider";
import recordedRate from "./fixtures/ecb-usd-rate.json";
import recordedOffers from "./fixtures/openrouter-endpoints-qwen4.json";
import recordedCatalog from "./fixtures/openrouter-models.json";
import { createMemoryDb } from "./memory-db";
import { useMemoryStorage } from "./memory-storage";

const QWEN = "qwen/qwen4-35b-a3b";
const NOW = "2026-12-30T10:00:00.000Z";
const base = parseCatalog(recordedCatalog).find(({ id }) => id === QWEN)!.price!;
const offers = parseOffers(recordedOffers);
const snapshot: PriceSnapshot = { model: QWEN, since: "2026-12-29T08:00:00.000Z", base, offers };
const pricing: Pricing = { rates: {}, snapshots: [snapshot], eurPerUsd: 0.5 };

const request: CompletionRequest = {
  credential: { provider: "openrouter", secret: "fake-key-1234567890", baseUrl: null },
  model: QWEN,
  capabilities: { webSearch: false, structuredOutput: true, vision: true },
  maxTokens: 1000,
  thinkingBudget: 0,
  system: "system",
  user: "user",
  images: [],
  webSearch: false,
  output: null,
};
const TOKENS = {
  prompt_tokens: 10_000,
  completion_tokens: 2000,
  prompt_tokens_details: { cached_tokens: 4000 },
};
const answerWith = (usage: object | undefined, changes = {}) => ({
  model: QWEN,
  provider: "DeepInfra",
  choices: [{ finish_reason: "stop", message: { content: "OK" } }],
  usage,
  ...changes,
});
const runCall = async (reply: object, using = pricing) => {
  const signal = new AbortController().signal;
  const { result } = await withFakeProvider([reply], () =>
    executeCall(request, { tier: "main", pricing: using, signal }),
  );
  if (result.status === "rejected") throw result.reason;
  return result.value.call;
};
const jobOf = (...calls: object[]): JobLog =>
  buildJob({ status: "done", callsJson: JSON.stringify(calls) });

const loseConnection = async () => Promise.reject(new TypeError("Failed to fetch"));

describe("the actual cost of an OpenRouter call", () => {
  test("is the charge of the response, with its provider, euros and rate", async () => {
    expect(await runCall(answerWith({ ...TOKENS, cost: 0.00123 }))).toMatchObject({
      usd: 0.00123,
      cost: 0.000615,
      eurPerUsd: 0.5,
      model: QWEN,
      endpoint: "DeepInfra",
      version: `OpenRouter/${snapshot.since}/usage.cost`,
      usage: { input: 10_000, cached: 4000, output: 2000 },
    });
  });
  test("comes from the snapshot and is marked when the response has no cost", async () => {
    const call = await runCall(answerWith(TOKENS));
    const usd = (6000 * 0.06 + 4000 * 0.003 + 2000 * 0.36) / 1e6;
    expect(call).toMatchObject({ derived: true, version: `OpenRouter/${snapshot.since}` });
    expect(call.usd).toBeCloseTo(usd, 12);
    const view = createElement(CallCosts, { job: jobOf(call), eurPerUsd: 0.5 });
    expect(renderToStaticMarkup(view)).toContain("išvestinė pagal kainoraštį");
  });
  test.each([400, 502])("an answer with only the error %d is free", async (status) => {
    const call = await runCall(Response.json({ error: { message: "No" } }, { status }));
    expect(call).toMatchObject({ usd: 0, cost: 0 });
  });
  test("a lost connection stays unknown, because the request can still cost money", async () => {
    const signal = new AbortController().signal;
    const originalFetch = globalThis.fetch;
    globalThis.fetch = Object.assign(loseConnection, originalFetch);
    const { call } = await executeCall(request, { tier: "main", pricing, signal }).finally(() => {
      globalThis.fetch = originalFetch;
    });
    expect(call.cost).toBeNull();
  });
  test("a strange provider field does not lose a paid answer", async () => {
    const call = await runCall(answerWith({ ...TOKENS, cost: 0.1 }, { provider: { id: 1 } }));
    expect(call.usd).toBe(0.1);
    expect(call.endpoint).toBeUndefined();
  });
});

describe("totals", () => {
  const paid = { at: NOW, tier: "main", provider: "openrouter", model: QWEN, ms: 1, version: "v" };
  const calls = [
    { ...paid, usd: 0.02, cost: 0.018, eurPerUsd: 0.9 },
    { ...paid, usd: 0.04, cost: 0.036, eurPerUsd: 0.9 },
  ];

  test("of the card, the idea and Stats are the sum of the charges, with nothing unknown", () => {
    const jobs = calls.map((call) => jobOf(call));
    const rows = { questions: [], conflicts: [], items: [], attachments: [] };
    const card = summarizeCards({ ...rows, jobs, eurPerUsd: 0.5 })("idea-1");
    expect(card).toMatchObject({ cost: "DI 0,03 €", hasUnknownCost: false });
    expect(totalOf(jobs, 0.5)).toBe("0,03 €");
    const detail = createElement(IdeaCosts, { jobs, questions: [], eurPerUsd: 0.5 });
    expect(renderToStaticMarkup(detail)).toContain("0,03 €");
    expect(dollarsOfJobs(jobs)).toBeCloseTo(0.06, 12);
  });
  test("follow a new exchange rate, but the stored dollars do not", () => {
    const jobs = [jobOf(...calls)];
    const before = structuredClone(jobs);
    expect(costOfJobs(jobs, 1).known).toBeCloseTo(0.06, 12);
    expect(costOfJobs(jobs, 0.5).known).toBeCloseTo(0.03, 12);
    expect(dollarsOfJobs(jobs)).toBeCloseTo(0.06, 12);
    expect(jobs).toEqual(before);
  });
  test("of older jobs keep the euros that they were saved with", () => {
    const old = jobOf({ ...paid, cost: 0.09, version: "OpenRouter/USD/2026-12-01/0.9" });
    expect(costOfJobs([old], 0.5).known).toBe(0.09);
    expect(dollarsOfJobs([old])).toBeCloseTo(0.1, 12);
  });
  test("never contain an estimate", () => {
    const routeJson = JSON.stringify({ tier: "main", estimate: 5, estimateLow: 1 });
    expect(costOfJobs([buildJob({ routeJson })], 0.5)).toEqual({ known: 0, unknown: 0 });
  });
});

describe("price versions", () => {
  test("only a changed price makes a new one", () => {
    expect(nextQuote(undefined, { model: QWEN, base, offers })).toEqual({ base, offers });
    expect(nextQuote(snapshot, { model: QWEN, base, offers })).toBeNull();
    expect(nextQuote(snapshot, { model: QWEN, base, offers: null })).toBeNull();
    expect(nextQuote(snapshot, { model: QWEN, base, offers: offers.slice(1) })).not.toBeNull();
  });
  test("old provider prices do not hide a newer catalog price", () => {
    const savedAt = Date.parse(NOW);
    const doubled = { rates: [0.12, 0.006, 0.72] as [number, number, number] };
    expect(offersInForce({ value: offers, savedAt }, savedAt + 1000)).toBe(offers);
    const outdated = offersInForce({ value: offers, savedAt }, savedAt + DAY_MS);
    expect(outdated).toBeNull();
    expect(nextQuote(snapshot, { model: QWEN, base: doubled, offers: outdated })).toEqual({
      base: doubled,
      offers: [],
    });
    expect(nextQuote(snapshot, { model: QWEN, base, offers: outdated })).toBeNull();
  });
  test("a refresh with a new price adds a row, and an old job keeps its total", async () => {
    const { db, read } = createMemoryDb({});
    const readRows = () => toSnapshots(read("priceSnapshot"));
    recordPrice(db, readRows(), { model: QWEN, base, offers });
    recordPrice(db, readRows(), { model: QWEN, base, offers });
    expect(readRows()).toHaveLength(1);
    const first = readRows()[0]!;

    const call = await runCall(answerWith(TOKENS), { ...pricing, snapshots: readRows() });
    const job = jobOf(call);
    const total = totalOf([job], 0.5);

    const doubled = { rates: [0.12, 0.006, 0.72] as [number, number, number] };
    recordPrice(db, readRows(), { model: QWEN, base: doubled, offers: [doubled] });
    expect(readRows()).toHaveLength(2);
    expect(readRows()[0]).toEqual(first);
    expect(totalOf([job], 0.5)).toBe(total);
    expect(call.version).toContain(first.since);
  });
  test("a call uses the version of its time, and the first one before that", () => {
    const later = { ...snapshot, since: "2026-12-31T00:00:00.000Z" };
    const versions = [snapshot, later];
    expect(snapshotAt(versions, QWEN, NOW)).toBe(snapshot);
    expect(snapshotAt(versions, QWEN, "2027-01-01")).toBe(later);
    expect(snapshotAt(versions, QWEN, "2026-01-01")).toBe(snapshot);
    expect(snapshotAt(versions, "other/model", NOW)).toBeUndefined();
  });
  test("a damaged row counts as missing", () => {
    const row = { model: QWEN, since: NOW, quoteJson: "{" };
    expect(toSnapshots([row as Parameters<typeof toSnapshots>[0][number]])).toEqual([]);
  });
});

describe("the estimate of a button", () => {
  const settings = { ...readSettings([]), providerId: "openrouter" as const, modelId: QWEN };
  const route = routeJob("consistency", settings, null, null, "main");
  const estimate = (using: Pricing, jobs: JobLog[] = []) =>
    estimateCost({ kind: "consistency", route, jobs, pricing: using, now: Date.parse(NOW) });
  /** 3072 tokens of the answer and 2048 thoughts. */
  const OUTPUT_CAP = JOB_LIMITS.consistency.thinking + JOB_LIMITS.consistency.answer;

  test("is a range when the providers charge differently", () => {
    const costs = offers.map(
      ({ rates }) => ((1500 * rates[0] + OUTPUT_CAP * rates[2]) / 1e6) * 0.5,
    );
    const planned = estimate(pricing);
    expect(planned.estimateLow).toBeCloseTo(Math.min(...costs), 12);
    expect(planned.estimate).toBeCloseTo(Math.max(...costs), 12);
    expect(describePrice(planned)).toMatch(/^apie 0,\d+-0,\d+ €$/);
  });
  test("is one value when all providers charge the same", () => {
    const planned = estimate({ ...pricing, snapshots: [{ ...snapshot, offers: [base] }] });
    expect(planned.estimateLow).toBeUndefined();
    expect(describePrice(planned)).toMatch(/^apie 0,\d+ €$/);
  });
  test("uses the input and the cached share of recent jobs of the same kind", () => {
    const usage = { input: 10_000, cached: 5000, output: 1 };
    const recent = { at: NOW, tier: "main", provider: "openrouter", model: QWEN, ms: 1, usage };
    const jobs = [
      jobOf({ ...recent, usd: 1, cost: 1, version: "v" }),
      {
        ...jobOf({ ...recent, usage: { ...usage, input: 1e6 }, cost: 1 }),
        jobKind: "title" as const,
      },
    ];
    const single = { ...pricing, snapshots: [{ ...snapshot, offers: [] }] };
    const usd = (5000 * 0.06 + 5000 * 0.003 + OUTPUT_CAP * 0.36) / 1e6;
    expect(estimate(single, jobs).estimate).toBeCloseTo(usd * 0.5, 12);
  });
  test("a real cost inside the range is no error", () => {
    const routeJson = JSON.stringify({ tier: "main", estimate: 0.03, estimateLow: 0.01 });
    const call = { at: NOW, tier: "main", model: QWEN, version: "v" };
    const withCost = (cost: number) => ({ ...jobOf({ ...call, cost }), routeJson });
    expect(estimateAccuracy([withCost(0.02)]).mean).toBe(0);
    expect(estimateAccuracy([withCost(0.05)]).mean).toBeCloseTo(0.02, 12);
  });
});

describe("the exchange rate", () => {
  useMemoryStorage();
  test("comes from the recorded ECB answer as euros for a dollar", () => {
    expect(parseEcbRate(recordedRate)).toEqual({ eurPerUsd: 1 / 1.0662, date: "2026-12-29" });
    expect(() => parseEcbRate({})).toThrow();
  });
  test("of the user wins over the ECB, and the built-in one is the last choice", () => {
    const manual = { eurPerUsd: 0.8, date: "2026-12-30" };
    const ecb = { eurPerUsd: 0.94, date: "2026-12-29" };
    expect(chooseRate(manual, ecb)).toEqual({ ...manual, source: "manual" });
    expect(chooseRate(null, ecb)).toEqual({ ...ecb, source: "ecb" });
    expect(chooseRate(null, null)).toEqual({ eurPerUsd: 0.9, date: null, source: "default" });
  });
  test("of the settings reaches the jobs", async () => {
    const value = JSON.stringify({ eurPerUsd: 0.8, date: "2026-12-30" });
    const { db } = createMemoryDb({
      setting: [{ id: "1", key: "exchangeRate", value, createdAt: NOW }],
    });
    expect(await loadPricing(db)).toEqual({ rates: {}, snapshots: [], eurPerUsd: 0.8 });
  });
  test("does not touch a price that the user entered in euros", () => {
    const usage = { input: 1e6, cached: 0, output: 0 };
    const call = { provider: "custom", model: "m", at: NOW, usage } as const;
    const charged = charge(call, { ...NO_PRICING, rates: { "custom/m": [3, 1, 9] } });
    expect(charged).toMatchObject({ cost: 3 });
    expect(charged.usd).toBeUndefined();
  });
});
