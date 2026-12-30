import { describe, expect, test } from "bun:test";
import { automationPlanOf, RECOMMENDED_BUDGET } from "@/features/automation/level";
import { paidAutomationBlocker } from "@/features/automation/paid-automation";
import { createScheduler } from "@/features/automation/scheduler";
import {
  canBeAutomatic,
  debounceOf,
  isLocalOnly,
  isOutdatedBy,
  kindsOf,
  triggerOf,
} from "@/features/automation/triggers";
import { hasEnoughPower } from "@/features/jobs/job-conditions";
import { DISMISSED_NOTE, foundNote, SUPERSEDED_NOTE } from "@/features/jobs/job-note";
import { describeResult } from "@/features/jobs/job-result";
import { openIdeaJobs } from "@/features/jobs/job-view";
import { readSettings } from "@/features/settings/setting-store";
import { JOB_KINDS } from "@/shared/statuses";
import { asId, buildJob } from "./builders";

describe("triggers", () => {
  test("only the jobs with an event run automatically by default", () => {
    const automatic: string[] = JOB_KINDS.filter((kind) => triggerOf(kind, {}) === "auto");
    expect(automatic.toSorted()).toEqual(
      [
        "analysis",
        "consistency",
        "embeddings",
        "glossary",
        "idea-reply",
        "image-description",
        "precise-description",
        "question-generation",
        "question-reply",
        "suggestion",
        "summary",
        "title",
        "topics",
      ].toSorted(),
    );
  });
  test("the check of the wording stays manual, also with a damaged setting", () => {
    expect(canBeAutomatic("wording-drift")).toBeFalse();
    expect(triggerOf("wording-drift", { "wording-drift": "auto" })).toBe("manual");
  });
  test("the choice of the user wins", () => {
    expect(triggerOf("idea-reply", { "idea-reply": "manual" })).toBe("manual");
    expect(triggerOf("analysis", { analysis: "off" })).toBe("off");
  });
  test("a saved decision starts the housekeeping, and the slow part waits for more decisions", () => {
    expect(kindsOf("decision-saved").toSorted()).toEqual(["embeddings", "glossary", "summary"]);
    expect(debounceOf("glossary")).toBeGreaterThan(0);
    expect(debounceOf("embeddings")).toBe(0);
  });
  test("new images start only their own notes, and only on the device", () => {
    expect(kindsOf("images-changed")).toEqual(["image-description"]);
    expect(isLocalOnly("image-description")).toBeTrue();
  });
  test("images and text do not make each other's jobs outdated", () => {
    expect(isOutdatedBy("image-description", "decision-saved")).toBeFalse();
    expect(isOutdatedBy("title", "images-changed")).toBeFalse();
    expect(isOutdatedBy("image-description", "images-changed")).toBeTrue();
    expect(isOutdatedBy("title", "inputs-changed")).toBeTrue();
  });
});

describe("scheduler", () => {
  const DELAY_MS = 20;
  test("joins several requests for the same work into one run", async () => {
    const runs: string[] = [];
    const scheduler = createScheduler(() => {});
    for (const run of ["first", "second", "third"])
      scheduler.schedule("glossary", DELAY_MS, async () => void runs.push(run));
    scheduler.schedule("summary", DELAY_MS, async () => void runs.push("summary"));
    expect(scheduler.isScheduled("glossary")).toBeTrue();
    await Bun.sleep(3 * DELAY_MS);
    expect(runs).toEqual(["third", "summary"]);
    expect(scheduler.isScheduled("glossary")).toBeFalse();
  });
  test("runs nothing after it is cleared", async () => {
    const runs: string[] = [];
    const scheduler = createScheduler(() => {});
    scheduler.schedule("glossary", DELAY_MS, async () => void runs.push("run"));
    scheduler.clear();
    await Bun.sleep(2 * DELAY_MS);
    expect(runs).toEqual([]);
  });
});

const spent = (cost: number, at = "2026-12-01T10:00:00.000Z") =>
  buildJob({
    status: "done",
    callsJson: JSON.stringify([{ at, model: "m", tier: "cheap", provider: "openai", cost }]),
  });

describe("paid automatic jobs", () => {
  const now = Date.parse("2026-12-29T10:00:00.000Z");
  const blockerWith = (changes: Partial<Parameters<typeof paidAutomationBlocker>[0]>) =>
    paidAutomationBlocker({
      settings: { automationLevel: "standard", paidAutomation: null, budget: 1 },
      route: { estimate: 0.1 },
      jobs: [],
      eurPerUsd: 0.9,
      now,
      ...changes,
    });

  test("run at the recommended level and cap until the user answers", () => {
    const settings = readSettings([]);
    expect(automationPlanOf(settings)).toEqual({ level: "standard", cap: RECOMMENDED_BUDGET });
    expect(blockerWith({ settings })).toBeNull();
    expect(blockerWith({ settings, jobs: [spent(RECOMMENDED_BUDGET)] })).toBe("budget");
  });
  test.each([
    ["the level is off", { automationLevel: "off", paidAutomation: null, budget: 5 }, "off"],
    [
      "the budget is zero",
      { automationLevel: "full", paidAutomation: null, budget: 0 },
      "free-only",
    ],
    [
      "an earlier version kept a no",
      { automationLevel: null, paidAutomation: false, budget: 5 },
      "free-only",
    ],
  ] as const)("do not start when %s", (_, settings, blocker) => {
    expect(blockerWith({ settings })).toBe(blocker);
  });
  test("start without a budget when they are free", () => {
    const settings = { automationLevel: "standard", paidAutomation: null, budget: 0 } as const;
    expect(blockerWith({ settings, route: { estimate: 0 } })).toBeNull();
  });
  test("need a known price", () => {
    expect(blockerWith({ route: { estimate: null } })).toBe("unknown-price");
  });
  test("stop at the cap, which counts this month and the jobs that still run", () => {
    expect(blockerWith({ jobs: [spent(0.95)] })).toBe("budget");
    expect(blockerWith({ jobs: [spent(0.95, "2026-11-30T10:00:00.000Z")] })).toBeNull();
    const running = buildJob({ routeJson: JSON.stringify({ tier: "cheap", estimate: 0.95 }) });
    expect(blockerWith({ jobs: [running] })).toBe("budget");
  });
});

test("a phone needs a charger or enough battery", () => {
  expect(hasEnoughPower({ charging: false, level: 0.49 }, 50)).toBeFalse();
  expect(hasEnoughPower({ charging: false, level: 0.5 }, 50)).toBeTrue();
  expect(hasEnoughPower({ charging: true, level: 0.05 }, 50)).toBeTrue();
});

describe("what the user sees about jobs", () => {
  const now = Date.parse("2026-01-01T10:00:01.000Z");
  const routeJson = JSON.stringify({ tier: "local", automatic: true });
  const failed = buildJob({ jobKind: "glossary", status: "failed", routeJson });

  test("a failed one stays open until the user closes it or a newer job replaces it", () => {
    expect(openIdeaJobs([failed], now)).toEqual([failed]);
    for (const note of [DISMISSED_NOTE, SUPERSEDED_NOTE])
      expect(openIdeaJobs([{ ...failed, note }], now)).toEqual([]);
    const newer = buildJob({
      id: asId("job-2"),
      jobKind: "glossary",
      status: "done",
      queuedAt: "2026-01-01T11:00:00.000Z",
    });
    expect(openIdeaJobs([failed, newer], now)).toEqual([]);
  });
  test("a job that the user started is listed too", () => {
    const manual = { ...failed, routeJson: null };
    expect(openIdeaJobs([manual], now)).toEqual([manual]);
  });
  test("a job of one question belongs to that question", () => {
    expect(openIdeaJobs([{ ...failed, targetId: "question-1" }], now)).toEqual([]);
  });
  test("an empty result has a message of its own", () => {
    const done = buildJob({ jobKind: "glossary", status: "done", note: foundNote(0) });
    expect(describeResult(done)).toBe("Terminų rinkimas baigtas: naujų terminų nerasta");
    expect(describeResult({ ...done, note: foundNote(3) })).toBe(
      "Terminų rinkimas baigtas: rasta 3",
    );
    expect(describeResult({ ...done, note: null })).toBeNull();
  });
});
