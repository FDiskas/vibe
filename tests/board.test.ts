import { describe, expect, test } from "bun:test";
import { summarizeCards } from "@/features/board/card-summary";
import { findActiveJob } from "@/features/jobs/job-view";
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
