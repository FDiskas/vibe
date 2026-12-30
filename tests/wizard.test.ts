import { describe, expect, test } from "bun:test";
import type { AnalysisReport, Question } from "@/db/rows";
import { isSettled, pipelineJobs } from "@/features/automation/pipeline";
import { productSetVersion } from "@/features/consistency/decision-set";
import { foundNote } from "@/features/jobs/job-note";
import { factsOf, type IdeaRows } from "@/features/wizard/idea-facts";
import { describeImpact, staleAfterChange } from "@/features/wizard/impact";
import { describeQuestionProgress, usualQuestionRange } from "@/features/wizard/progress";
import { nextStepOf, stepKey } from "@/features/wizard/wizard-step";
import { detourOf, pathTo, positionOn } from "@/features/wizard/wizard-path";
import {
  asId,
  buildConflict,
  buildIdea,
  buildJob,
  buildProposal,
  buildQuestion,
  buildTechnologyItem,
} from "./builders";

const NOW = Date.parse("2026-01-05T10:00:00.000Z");
const CHOICES = JSON.stringify({
  options: [
    { label: "Taip", tradeOff: "Greičiau", decision: "Taip." },
    { label: "Ne", tradeOff: "Pigiau", decision: "Ne." },
  ],
  recommended: "Taip",
  why: "Greičiau.",
});

const answered = buildQuestion({ optionsJson: CHOICES });
const second = buildQuestion({ id: asId("question-2"), position: "a1", title: "Kaina?" });
const openQuestion = (changes: Partial<Question> = {}) =>
  buildQuestion({
    id: asId("open"),
    status: "open",
    decisionMarkdown: null,
    resolvedAt: null,
    position: "a5",
    optionsJson: CHOICES,
    ...changes,
  });
const nothingFound = buildJob({
  jobKind: "question-generation",
  status: "done",
  note: foundNote(0),
  queuedAt: "2026-01-02T10:00:00.000Z",
});
const confirmed = buildProposal({
  kind: "precise",
  status: "accepted",
  decisionsKey: productSetVersion([answered]),
});
const report = (changes: object = {}) =>
  ({
    id: "report-1",
    ideaId: "idea-1",
    createdAt: "2026-01-04T10:00:00.000Z",
    reportMarkdown: "Galima.",
    reviewedAt: null,
    ...changes,
  }) as unknown as AnalysisReport;

const rowsOf = (changes: Partial<IdeaRows> = {}): IdeaRows => ({
  idea: buildIdea(),
  questions: [answered],
  conflicts: [],
  jobs: [nothingFound],
  proposals: [],
  reports: [],
  technologyItems: [],
  items: [],
  ...changes,
});
const nextOf = (changes: Partial<IdeaRows> = {}): string => {
  const rows = rowsOf(changes);
  return stepKey(nextStepOf(rows.idea, factsOf(rows, NOW)));
};
const jobsOf = (changes: Partial<IdeaRows>, level: "off" | "standard" | "full" = "standard") => {
  const rows = rowsOf(changes);
  return pipelineJobs(rows, factsOf(rows, NOW), level).map(({ kind }) => kind);
};

describe("the next step", () => {
  const described = { proposals: [confirmed] };
  const reviewed = { ...described, reports: [report({ reviewedAt: "2026-01-04T11:00:00.000Z" })] };
  test.each([
    ["an open question", { questions: [answered, openQuestion()] }, "question:open"],
    ["no description yet", {}, "description"],
    ["a confirmed description", described, "analysis"],
    ["a report nobody read", { ...described, reports: [report()] }, "analysis"],
    [
      "a technology that waits",
      { ...reviewed, technologyItems: [buildTechnologyItem()] },
      "analysis",
    ],
    ["a reviewed analysis", reviewed, "export"],
    ["a skipped analysis", { ...described, idea: buildIdea({ isAnalysisSkipped: 1 }) }, "export"],
    [
      "a finished export",
      { ...reviewed, idea: buildIdea({ exportedAt: "2026-01-04T12:00:00.000Z" }) },
      "build",
    ],
    [
      "the start of the work without a description",
      { idea: buildIdea({ isImplementing: 1 }) },
      "build",
    ],
    ["a finished idea", { idea: buildIdea({ status: "done" }) }, "done"],
  ] as Array<[string, Partial<IdeaRows>, string]>)("after %s", (_, rows, key) => {
    expect(nextOf(rows)).toBe(key);
  });

  test("a postponed question comes back after the others and before the description", () => {
    const postponed = openQuestion({ postponedAt: "2026-01-03T10:00:00.000Z" });
    const other = openQuestion({ id: asId("other"), position: "a9" });
    expect(nextOf({ questions: [answered, postponed, other] })).toBe("question:other");
    expect(nextOf({ questions: [answered, postponed] })).toBe("question:open");
  });

  test("a contradiction comes before the description", () => {
    const conflict = buildConflict({
      sourceA: "question:question-1",
      sourceB: "question:question-2",
      statementA: answered.decisionMarkdown!,
      statementB: second.decisionMarkdown!,
    });
    expect(nextOf({ questions: [answered, second], conflicts: [conflict] })).toStartWith(
      "conflict:",
    );
  });
});

describe("the path", () => {
  const facts = factsOf(rowsOf({ questions: [answered, second] }), NOW);
  const path = pathTo({ stage: "analysis" }, facts);

  test("holds every finished step in order", () => {
    expect(path.map(stepKey)).toEqual([
      "question:question-1",
      "question:question-2",
      "description",
      "analysis",
    ]);
  });
  test("resumes the saved step and knows the way back and on", () => {
    const position = positionOn(path, "question:question-2");
    expect(stepKey(position.current)).toBe("question:question-2");
    expect(stepKey(position.previous!)).toBe("question:question-1");
    expect(stepKey(position.following!)).toBe("description");
    expect(position.isReview).toBeTrue();
  });
  test("opens the next step when the saved one is gone", () => {
    expect(positionOn(path, "question:gone")).toMatchObject({
      current: { stage: "analysis" },
      isReview: false,
    });
  });
  test("allows a look at a later step, but not at a missing one", () => {
    const rows = { questions: [answered], conflicts: [] };
    expect(detourOf("export", rows)).toEqual({ stage: "export" });
    expect(detourOf("done", rows)).toBeNull();
    expect(detourOf("question:gone", rows)).toBeNull();
    expect(positionOn(path, "export", { stage: "export" })).toMatchObject({
      current: { stage: "export" },
      previous: { stage: "analysis" },
    });
  });
});

const facts = (changes: Partial<IdeaRows>) => factsOf(rowsOf(changes), NOW);

describe("the progress", () => {
  const searching = facts({ questions: [answered, openQuestion()], jobs: [] });

  test("shows no total while Amber can still ask more", () => {
    expect(describeQuestionProgress({ questionId: "open", facts: searching, usual: null })).toBe(
      "Klausimas 2",
    );
  });
  test("shows only the usual range, and drops it when it does not hold", () => {
    const usual = { from: 8, to: 12 };
    const text = (range: typeof usual) =>
      describeQuestionProgress({ questionId: "open", facts: searching, usual: range });
    expect(text(usual)).toBe("Klausimas 2 · paprastai būna 8–12");
    expect(text({ from: 1, to: 1 })).toBe("Klausimas 2");
  });
  test("shows the exact total when nothing more will come", () => {
    const closed = facts({ questions: [answered, second] });
    expect(describeQuestionProgress({ questionId: "question-1", facts: closed, usual: null })).toBe(
      "Klausimas 1 iš 2",
    );
  });
  test("names no question while none stands on the screen", () => {
    const idle = facts({ questions: [answered] });
    expect(describeQuestionProgress({ questionId: null, facts: idle, usual: null })).toBe(
      "Atsakyta klausimų: 1",
    );
  });
  test("learns the range only from enough ideas", () => {
    expect(usualQuestionRange([8, 0, 12])).toBeNull();
    expect(usualQuestionRange([8, 9, 10, 11, 40])).toEqual({ from: 9, to: 11 });
  });
});

describe("a changed answer", () => {
  test("names the later steps that become stale", () => {
    const stale = staleAfterChange(buildIdea({ exportedAt: "2026-01-04T12:00:00.000Z" }), {
      description: "confirmed",
      analysis: "reviewed",
      isExported: true,
    });
    expect(describeImpact(stale)).toContain("aprašymas, analizė, eksportas");
  });
});

describe("the pipeline", () => {
  const inQuestions = buildIdea({ status: "questions" });
  test("prepares the next question while the user reads this one", () => {
    const rows = { idea: inQuestions, questions: [openQuestion()], jobs: [] };
    expect(jobsOf(rows)).toEqual(["question-generation"]);
    expect(jobsOf(rows, "off")).toEqual([]);
  });
  test("gives choices to an older question that has none", () => {
    const old = openQuestion({ optionsJson: null, bodyMarkdown: "Kaip?" });
    const reserve = openQuestion({ id: asId("reserve") });
    expect(jobsOf({ idea: inQuestions, questions: [old, reserve] })).toEqual(["suggestion"]);
  });
  test("checks two decisions, and one decision has nothing to contradict", () => {
    expect(jobsOf({ idea: inQuestions, questions: [answered, second] })).toContain("consistency");
    expect(jobsOf({ idea: inQuestions, questions: [answered] })).not.toContain("consistency");
  });
  test("writes the description when the questions end, and never twice for the same answers", () => {
    expect(jobsOf({})).toEqual(["precise-description"]);
    const failed = buildJob({
      jobKind: "precise-description",
      status: "failed",
      queuedAt: "2026-01-04T10:00:00.000Z",
    });
    expect(jobsOf({ jobs: [nothingFound, failed] })).toEqual([]);
  });
  test("analyses by itself only at the full level", () => {
    const rows = { proposals: [confirmed] };
    expect(jobsOf(rows)).toEqual([]);
    expect(jobsOf(rows, "full")).toEqual(["analysis"]);
  });
  test("leaves an archived and a finished idea alone", () => {
    expect(jobsOf({ idea: buildIdea({ isArchived: 1 }) })).toEqual([]);
    expect(jobsOf({ idea: buildIdea({ status: "done" }) })).toEqual([]);
  });

  const settled = (changes: Partial<IdeaRows>): boolean => {
    const rows = rowsOf({ idea: inQuestions, ...changes });
    return isSettled(rows, factsOf(rows, NOW));
  };
  test("moves an answered idea on, but not over a postponed question", () => {
    expect(settled({})).toBeTrue();
    const postponed = openQuestion({ postponedAt: "2026-01-03T10:00:00.000Z" });
    expect(settled({ questions: [answered, postponed] })).toBeFalse();
  });
  test("does not repeat a move that the user took back", () => {
    const idea = buildIdea({ status: "questions", settledKey: productSetVersion([answered]) });
    expect(settled({ idea })).toBeFalse();
  });
});
