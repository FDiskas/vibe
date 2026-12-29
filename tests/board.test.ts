import { describe, expect, test } from "bun:test";
import { summarizeCards } from "@/features/board/card-summary";
import { firstSection } from "@/features/idea/idea-sections";
import { findActiveJob, jobSignalOf } from "@/features/jobs/job-view";
import { DISMISSED_NOTE } from "@/features/jobs/job-note";
import { JOB_STUCK_AFTER_MS } from "@/shared/limits";
import { asId, buildJob } from "./builders";

const START = Date.parse("2026-01-01T10:00:00.000Z");
const NO_ROWS = { questions: [], conflicts: [], items: [], attachments: [] };

describe("unfinished jobs of a card", () => {
  const ideaJob = buildJob({ id: asId("idea-job") });
  const questionJob = buildJob({
    id: asId("question-job"),
    jobKind: "question-reply",
    targetId: "question-1",
  });
  const otherIdeaJob = buildJob({ id: asId("other"), ideaId: asId("idea-2") });
  const doneJob = buildJob({ id: asId("done"), status: "done" });
  const summaryOf = summarizeCards({
    ...NO_ROWS,
    jobs: [ideaJob, questionJob, otherIdeaJob, doneJob],
  });

  test("include the idea and its questions, but not other ideas or finished jobs", () => {
    expect(summaryOf("idea-1").unfinishedJobs).toEqual([ideaJob, questionJob]);
  });
  test("are empty for an idea without jobs", () => {
    expect(summaryOf("idea-3").unfinishedJobs).toEqual([]);
  });
});

describe("findActiveJob", () => {
  const waiting = buildJob({ status: "queued", startedAt: null, jobKind: "analysis" });

  test("prefers a running job to a waiting one", () => {
    expect(findActiveJob([waiting, buildJob()], START)).toEqual({
      kind: "consistency",
      state: "running",
    });
  });
  test("shows a waiting job when nothing runs", () => {
    expect(findActiveJob([waiting], START)).toEqual({ kind: "analysis", state: "waiting" });
  });
  test("ignores a job that is stuck", () => {
    expect(findActiveJob([buildJob()], START + JOB_STUCK_AFTER_MS)).toBeNull();
  });
  test("is null without jobs", () => {
    expect(findActiveJob([], START)).toBeNull();
  });
});

describe("jobSignalOf", () => {
  const failed = buildJob({ id: asId("old"), status: "failed", queuedAt: "2026-01-01T09:00:00Z" });
  const running = buildJob({ id: asId("new") });

  test("is null without jobs and after a finished job", () => {
    expect(jobSignalOf([], START)).toBeNull();
    expect(jobSignalOf([buildJob({ status: "done" })], START)).toBeNull();
  });
  test("tells about a job that needs the user", () => {
    expect(jobSignalOf([failed], START)).toBe("problem");
  });
  test("a newer attempt replaces the problem", () => {
    expect(jobSignalOf([failed, running], START)).toBe("active");
    expect(jobSignalOf([failed, { ...running, status: "done" }], START)).toBeNull();
  });
  test("ignores a problem that the user closed", () => {
    expect(jobSignalOf([{ ...failed, note: DISMISSED_NOTE }], START)).toBeNull();
  });
});

describe("firstSection", () => {
  test("follows the status", () => {
    expect(firstSection("idea", false)).toBe("overview");
    expect(firstSection("done", false)).toBe("verification");
  });
  test("an open conflict comes first in every status", () => {
    expect(firstSection("ready", true)).toBe("conflicts");
  });
});

const hasCost = (job: ReturnType<typeof buildJob>): boolean =>
  summarizeCards({ ...NO_ROWS, jobs: [job] })("idea-1").hasCost;

describe("cost on a card", () => {
  test("shows only when something was paid or its price is unknown", () => {
    expect(hasCost(buildJob({ status: "queued" }))).toBe(false);
    expect(hasCost(buildJob({ status: "done", callsJson: null }))).toBe(true);
  });
});
