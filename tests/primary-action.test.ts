import { describe, expect, test } from "bun:test";
import { primaryActionOf } from "@/features/idea/primary-action";
import { foundNote } from "@/features/jobs/job-note";
import { buildIdea, buildJob, buildQuestion } from "./builders";

const LATER = "2026-01-02T10:00:00.000Z";
const nothingFound = buildJob({
  jobKind: "question-generation",
  status: "done",
  note: foundNote(0),
  queuedAt: LATER,
});
const inQuestions = { idea: buildIdea({ status: "questions" }), questions: [buildQuestion()] };

describe("primaryActionOf", () => {
  test.each([
    ["idea", "discuss"],
    ["questions", "ask"],
    ["ready", "export"],
    ["done", "verify"],
  ] as const)("status %s offers %s", (status, action) => {
    expect(primaryActionOf({ idea: buildIdea({ status }), questions: [], jobs: [] })).toBe(action);
  });

  test("an open question comes first", () => {
    const questions = [buildQuestion({ status: "open" })];
    expect(primaryActionOf({ ...inQuestions, questions, jobs: [nothingFound] })).toBe("answer");
  });

  test("the description is next when no question is left", () => {
    expect(primaryActionOf({ ...inQuestions, jobs: [nothingFound] })).toBe("prepare");
  });

  test.each([
    ["found a question", { note: foundNote(1) }],
    ["failed", { status: "failed" }],
  ] as const)("the questions go on when the last look %s", (_, changes) => {
    const jobs = [{ ...nothingFound, ...changes }];
    expect(primaryActionOf({ ...inQuestions, jobs })).toBe("ask");
  });

  test("the questions go on after somebody added one", () => {
    const questions = [buildQuestion({ createdAt: "2026-01-03T10:00:00.000Z" })];
    expect(primaryActionOf({ ...inQuestions, questions, jobs: [nothingFound] })).toBe("ask");
  });

  test("an archived idea can only come back", () => {
    const idea = buildIdea({ status: "done", isArchived: 1 });
    expect(primaryActionOf({ idea, questions: [], jobs: [] })).toBe("restore");
  });
});
