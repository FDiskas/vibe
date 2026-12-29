import { describe, test, expect } from "bun:test";
import { reportedUsage } from "@/features/ai/providers/usage";
import { describePrice, estimateAccuracy, estimateCost } from "@/features/costs/estimate";
import {
  callsOf,
  costOfJobs,
  formatCost,
  formatCostPerDecision,
  formatShortCost,
  sumCosts,
  totalOf,
} from "@/features/costs/ledger";
import { euro } from "@/features/costs/money";
import { charge } from "@/features/costs/charge";
import { isPriceMissing, REJECTED, type Price } from "@/features/costs/prices";
import { routeJob } from "@/features/routing/policy";
import { readSettings } from "@/features/settings/setting-store";
import { summarizeCards } from "@/features/board/card-summary";
import { buildJob, NO_PRICING } from "./builders";

const EUR_PER_USD = NO_PRICING.eurPerUsd;

test("provider token conventions count thinking and cache only once", () => {
  expect(
    reportedUsage("openai", {
      input_tokens: 100,
      output_tokens: 50,
      input_tokens_details: { cached_tokens: 30 },
      output_tokens_details: { reasoning_tokens: 20 },
    }),
  ).toMatchObject({ input: 100, output: 50, cached: 30, reasoning: 20 });
  expect(
    reportedUsage("gemini", {
      promptTokenCount: 100,
      candidatesTokenCount: 30,
      cachedContentTokenCount: 20,
      thoughtsTokenCount: 25,
    }),
  ).toMatchObject({ input: 100, output: 55, cached: 20, reasoning: 25 });
  expect(
    reportedUsage("anthropic", {
      input_tokens: 40,
      cache_read_input_tokens: 35,
      cache_creation_input_tokens: 25,
      output_tokens: 50,
    }),
  ).toMatchObject({ input: 100, output: 50, cached: 35, writes: 25 });
  expect(reportedUsage("custom", {})).toBeUndefined();
  expect(
    charge({ provider: "custom", model: "unknown", at: "2026-12-29" }, NO_PRICING).cost,
  ).toBeNull();
});
test("historical ledger uses dated rates and is the only source for totals", () => {
  const table: Price[] = [{ model: "m", since: "2026-01-01", rates: [2, 1, 6] }];
  const usage = { input: 1000, output: 100, cached: 250 };
  const at = "2026-12-01";
  const priced = { provider: "openai", model: "m", usage } as const;
  const charged = charge({ ...priced, at }, NO_PRICING, table);
  expect(charged.cost).toBeCloseTo(0.002115, 9);
  const call = { ...charged, at, usage, tier: "cheap", provider: "openai", model: "m", ms: 340 };
  const jobs = [
    buildJob({
      status: "done",
      routeJson: JSON.stringify({ estimate: 0.002 }),
      callsJson: JSON.stringify([call]),
    }),
    buildJob({
      status: "done",
      callsJson: JSON.stringify([{ ...call, tier: "local", usd: 0, cost: 0 }]),
    }),
  ];
  table.push({ model: "m", since: "2027-01-01", rates: [20, 10, 60] });
  expect(charge({ ...priced, at: "2027-01-01" }, NO_PRICING, table).cost).toBeCloseTo(0.02115, 9);
  expect(sumCosts(jobs.flatMap(callsOf))).toEqual({ known: charged.cost!, unknown: 0 });
  const summary = summarizeCards({
    jobs,
    questions: [],
    items: [],
    attachments: [],
    conflicts: [],
    eurPerUsd: EUR_PER_USD,
  });
  expect(summary("idea-1").cost).toBe(`DI ${euro(charged.cost)}`);
  expect(totalOf(jobs, EUR_PER_USD)).toBe(euro(charged.cost));
  expect(estimateAccuracy(jobs)).toEqual({ count: 1, mean: expect.closeTo(0.000115, 9) });
});

const NOW = Date.parse("2026-12-29T10:00:00.000Z");
const call = (changes: object) => ({
  at: "2026-12-29T09:00:00.000Z",
  tier: "cheap",
  provider: "openai",
  model: "gpt-5.4-mini",
  cost: 0.0004,
  version: "test",
  ms: 10,
  ...changes,
});
const doneJob = (calls: object[], route: object = { tier: "cheap" }) =>
  buildJob({
    status: "done",
    routeJson: JSON.stringify(route),
    callsJson: JSON.stringify(calls),
  });

describe("known and unknown costs", () => {
  test.each([
    [0, "0,000769 €"],
    [1, "0,000769 € + 1 nežinoma kaina"],
    [3, "0,000769 € + 3 nežinomos kainos"],
    [10, "0,000769 € + 10 nežinomų kainų"],
    [21, "0,000769 € + 21 nežinoma kaina"],
  ])("a total with %d unknown prices names them", (unknown, text) => {
    expect(formatCost({ known: 0.000769, unknown })).toBe(text);
  });
  test("a total without any known price is never a bare question mark", () => {
    expect(totalOf([doneJob([call({ cost: null })])], EUR_PER_USD)).toBe("0 € + 1 nežinoma kaina");
  });
  test("a finished job without saved calls counts as one unknown price", () => {
    expect(costOfJobs([buildJob({ status: "done", callsJson: null })], EUR_PER_USD)).toEqual({
      known: 0,
      unknown: 1,
    });
  });
  test("the card shows the same known sum as Stats and admits the unknown part", () => {
    const jobs = [doneJob([call({}), call({ cost: null })]), buildJob({ status: "done" })];
    const rows = {
      questions: [],
      items: [],
      attachments: [],
      conflicts: [],
      eurPerUsd: EUR_PER_USD,
    };
    expect(summarizeCards({ ...rows, jobs })("idea-1").cost).toBe(
      formatShortCost(costOfJobs(jobs, EUR_PER_USD)),
    );
  });
  test("cost per decision uses the known sum and says that it is partial", () => {
    expect(formatCostPerDecision({ known: 0.000765, unknown: 3 }, 15)).toBe(
      "0,000051 € + nežinoma (15 sprendimų)",
    );
    expect(formatCostPerDecision({ known: 0.02, unknown: 0 }, 1)).toBe("0,02 € (1 sprendimas)");
    expect(formatCostPerDecision({ known: 0.02, unknown: 0 }, 0)).toBe("dar nėra sprendimų");
  });
});

describe("estimates", () => {
  const settings = {
    ...readSettings([]),
    providerId: "openai" as const,
    modelId: "gpt-6.3-astra",
  };
  const estimate = (override: "local" | "cheap" | "main", jobs = [doneJob([])]) => {
    const kind = "consistency" as const;
    const route = routeJob(kind, settings, null, "Qwen", override);
    return estimateCost({ kind, route, jobs, pricing: NO_PRICING, now: NOW });
  };
  test("a local job costs 0 €", () => {
    expect(describePrice(estimate("local"))).toBe("0 €");
  });
  test("the first estimate uses the price table", () => {
    expect(estimate("cheap").estimate).toBeCloseTo(((1500 * 0.75 + 600 * 4.5) / 1e6) * 0.9, 9);
  });
  test("later estimates use calls of the same model only", () => {
    const jobs = [
      doneJob([call({ model: "gpt-5.4-mini-2026-03-17", cost: 0.002 })]),
      doneJob([call({ model: "gpt-4.1", cost: 9 })]),
    ];
    expect(estimate("cheap", jobs).estimate).toBeCloseTo(0.002, 9);
  });
  test("a refused request does not make a paid model look free", () => {
    const refused = doneJob([call({ cost: 0, version: REJECTED })]);
    expect(estimate("cheap", [refused]).estimate).toBeGreaterThan(0);
  });
  test("accuracy has no number before the first estimated job, and one after it", () => {
    expect(estimateAccuracy([doneJob([call({})])])).toEqual({ count: 0, mean: null });
    const local = doneJob([call({ tier: "local", cost: 0 })], { tier: "local", estimate: 0 });
    expect(estimateAccuracy([local])).toEqual({ count: 1, mean: 0 });
  });
});

describe("free models", () => {
  const FREE = "nvidia/nemotron-3.5-super-vl:free";
  test("cost 0 € with and without reported usage", () => {
    expect(charge({ provider: "openrouter", model: FREE, at: "2026-12-29" }, NO_PRICING).cost).toBe(
      0,
    );
    const usage = { input: 9, cached: 0, output: 9 };
    expect(
      charge({ provider: "custom", model: FREE, at: "2026-12-29", usage }, NO_PRICING).cost,
    ).toBe(0);
  });
  test("are estimated as 0 €", () => {
    const settings = {
      ...readSettings([]),
      providerId: "openrouter" as const,
      modelId: FREE,
    };
    const route = routeJob("consistency", settings, null, null, "main");
    const price = estimateCost({
      kind: "consistency",
      route,
      jobs: [],
      pricing: NO_PRICING,
      now: NOW,
    });
    expect(describePrice(price)).toBe("0 €");
  });
  test("older rows without a price total as 0 €", () => {
    expect(totalOf([doneJob([call({ model: FREE, cost: null })])], EUR_PER_USD)).toBe("0 €");
    const answeredByOtherName = doneJob([call({ model: "nvidia/nemotron", cost: null })], {
      tier: "cheap",
      models: { local: "", cheap: FREE, main: FREE },
    });
    expect(totalOf([answeredByOtherName], EUR_PER_USD)).toBe("0 €");
  });
  test("are never offered for the price table, unlike a model that is missing from it", () => {
    const options = { date: "2026-12-29", rates: {} };
    expect(isPriceMissing("openrouter", FREE, options)).toBeFalse();
    expect(isPriceMissing("openrouter", "maker/new-model", options)).toBeFalse();
    expect(isPriceMissing("openai", "gpt-new", options)).toBeTrue();
    expect(isPriceMissing("openai", "gpt-4.1", options)).toBeFalse();
    const rates = { "openai/gpt-new": [1, 1, 1] as [number, number, number] };
    expect(isPriceMissing("openai", "gpt-new", { ...options, rates })).toBeFalse();
  });
});
