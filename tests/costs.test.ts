import { test, expect } from "bun:test";
import { reportedUsage } from "@/features/ai/providers/usage";
import { charge, type Price } from "@/features/costs/prices";
import { accuracy, callsOf, totalOf, recentEstimate, sum, euro } from "@/features/costs/ledger";
import { summarizeCards } from "@/features/board/card-summary";
import { buildJob } from "./builders";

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
  expect(charge("custom", "unknown", "2026-12-29").cost).toBeNull();
});
test("historical ledger uses dated rates and is the only source for totals", () => {
  const table: Price[] = [{ model: "m", since: "2026-01-01", rates: [2, 1, 6] }];
  const usage = { input: 1000, output: 100, cached: 250 };
  const at = "2026-12-01";
  const charged = charge("openai", "m", at, usage, undefined, table);
  expect(charged.cost).toBeCloseTo(0.002115, 9);
  const call = { ...charged, at, usage, tier: "cheap", provider: "openai", model: "m", ms: 340 };
  const jobs = [
    buildJob({
      status: "done",
      routeJson: JSON.stringify({ estimate: 0.002 }),
      callsJson: JSON.stringify([call]),
    }),
    buildJob({ status: "done", callsJson: JSON.stringify([{ ...call, tier: "local", cost: 0 }]) }),
  ];
  table.push({ model: "m", since: "2027-01-01", rates: [20, 10, 60] });
  expect(charge("openai", "m", "2027-01-01", usage, undefined, table).cost).toBeCloseTo(0.02115, 9);
  expect(sum(jobs.flatMap(callsOf))).toBe(charged.cost!);
  const summary = summarizeCards({
    jobs,
    questions: [],
    items: [],
    attachments: [],
    conflicts: [],
  });
  expect(summary("idea-1").cost).toBe(euro(charged.cost));
  expect(totalOf(jobs)).toBe(euro(charged.cost));
  expect(recentEstimate(jobs, "consistency", "cheap")).toBe(charged.cost);
  expect(recentEstimate(jobs, "analysis", "cheap")).toBeNull();
  expect(accuracy(jobs).mean).toBeCloseTo(0.000115, 9);
  expect(totalOf([buildJob({ status: "done", callsJson: null })])).toContain("nežinoma");
});
