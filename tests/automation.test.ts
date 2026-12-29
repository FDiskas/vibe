import { describe, expect, test } from "bun:test";
import { paidAutomationBlocker } from "@/features/automation/paid-automation";
import { createScheduler } from "@/features/automation/scheduler";
import { canBeAutomatic, debounceOf, kindsOf, triggerOf } from "@/features/automation/triggers";
import { hasEnoughPower } from "@/features/jobs/job-conditions";
import { DISMISSED_NOTE, foundNote, SUPERSEDED_NOTE } from "@/features/jobs/job-note";
import { describeResult } from "@/features/jobs/job-result";
import { countStoppedAutomaticJobs, openIdeaJobs } from "@/features/jobs/job-view";
import { readSettings } from "@/features/settings/setting-store";
import { JOB_KINDS } from "@/shared/statuses";
import { asId, buildJob } from "./builders";

describe("triggers", () => {
  test("only the jobs with an event run automatically by default", () => {
    const automatic: string[] = JOB_KINDS.filter((kind) => triggerOf(kind, {}) === "auto");
    expect(automatic.toSorted()).toEqual(
      [
        "embeddings",
        "glossary",
        "idea-reply",
        "pre-check",
        "question-reply",
        "summary",
        "title",
        "topics",
      ].toSorted(),
    );
  });
  test("the final consistency check stays manual, also with a damaged setting", () => {
    expect(canBeAutomatic("consistency")).toBeFalse();
    expect(triggerOf("consistency", { consistency: "auto" })).toBe("manual");
  });
  test("the choice of the user wins", () => {
    expect(triggerOf("idea-reply", { "idea-reply": "manual" })).toBe("manual");
    expect(triggerOf("analysis", { analysis: "off" })).toBe("off");
  });
  test("a saved decision starts four kinds, and the slow ones wait for more decisions", () => {
    expect(kindsOf("decision-saved").toSorted()).toEqual([
      "embeddings",
      "glossary",
      "pre-check",
      "summary",
    ]);
    expect(debounceOf("glossary")).toBeGreaterThan(0);
    expect(debounceOf("embeddings")).toBe(0);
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
      settings: { paidAutomation: true, budget: 1 },
      route: { estimate: 0.1 },
      jobs: [],
      eurPerUsd: 0.9,
      now,
      ...changes,
    });

  test("never start with the default settings", () => {
    expect(blockerWith({ settings: readSettings([]) })).not.toBeNull();
  });
  test("need both the permission and a monthly budget", () => {
    expect(blockerWith({ settings: { paidAutomation: true, budget: 0 } })).not.toBeNull();
    expect(blockerWith({ settings: { paidAutomation: false, budget: 5 } })).not.toBeNull();
    expect(blockerWith({})).toBeNull();
  });
  test("need a known price", () => {
    expect(blockerWith({ route: { estimate: null } })).toContain("nežinoma");
  });
  test("stop at the cap, which counts this month and the jobs that still run", () => {
    expect(blockerWith({ jobs: [spent(0.95)] })).toContain("biudžetą");
    expect(blockerWith({ jobs: [spent(0.95, "2026-11-30T10:00:00.000Z")] })).toBeNull();
    const running = buildJob({ routeJson: JSON.stringify({ tier: "cheap", estimate: 0.95 }) });
    expect(blockerWith({ jobs: [running] })).toContain("biudžetą");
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
    expect(countStoppedAutomaticJobs([failed])).toBe(1);
    for (const note of [DISMISSED_NOTE, SUPERSEDED_NOTE])
      expect(openIdeaJobs([{ ...failed, note }], now)).toEqual([]);
    const newer = buildJob({
      id: asId("job-2"),
      jobKind: "glossary",
      status: "done",
      queuedAt: "2026-01-01T11:00:00.000Z",
    });
    expect(countStoppedAutomaticJobs([failed, newer])).toBe(0);
  });
  test("a job that the user started is listed too, but does not count as automatic", () => {
    const manual = { ...failed, routeJson: null };
    expect(openIdeaJobs([manual], now)).toEqual([manual]);
    expect(countStoppedAutomaticJobs([manual])).toBe(0);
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
