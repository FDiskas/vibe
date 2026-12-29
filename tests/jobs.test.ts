import { describe, expect, test } from "bun:test";
import { extractJson } from "@/features/ai/extract-json";
import { INTERRUPTED_NOTE } from "@/features/jobs/job-note";
import { isJobActive, latestJob, toJobView } from "@/features/jobs/job-view";
import { JOB_SLOW_AFTER_MS, JOB_STUCK_AFTER_MS } from "@/shared/limits";
import { asId, buildJob } from "./builders";

const START = Date.parse("2026-01-01T10:00:00.000Z");

describe("toJobView", () => {
  test.each([
    [JOB_SLOW_AFTER_MS - 1, { state: "running", isSlow: false }],
    [JOB_SLOW_AFTER_MS, { state: "running", isSlow: true }],
    [JOB_STUCK_AFTER_MS, { state: "stuck", elapsedMs: JOB_STUCK_AFTER_MS }],
  ])("after %i ms", (elapsed, expected) => {
    expect(toJobView(buildJob(), START + elapsed)).toMatchObject(expected);
  });
  test("an interrupted job is not active", () => {
    const view = toJobView(buildJob({ status: "stuck", note: INTERRUPTED_NOTE }), START);
    expect(view).toEqual({ state: "interrupted" });
    expect(isJobActive(view)).toBe(false);
  });
});

test("the latest job of a target wins", () => {
  const older = buildJob({ id: asId("old") });
  const newer = buildJob({
    id: asId("new"),
    queuedAt: "2026-01-02T10:00:00.000Z",
  });
  const other = buildJob({
    id: asId("other"),
    targetId: "q",
    queuedAt: "2026-01-03T10:00:00.000Z",
  });
  expect(latestJob([newer, other, older], "consistency", null)).toBe(newer);
});

test.each([
  ['{"a":1}', { a: 1 }],
  ['Štai:\n```json\n{"a":1}\n```', { a: 1 }],
  ["ne json", undefined],
])("extractJson(%j)", (text, expected) => {
  expect(extractJson(text)).toEqual(expected);
});
