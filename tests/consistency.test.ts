import { describe, expect, test } from "bun:test";
import { CHECK_RULES, type ContradictionsRecord } from "@/features/consistency/check-record";
import { planConflicts } from "@/features/consistency/conflict-plan";
import { parseSource } from "@/features/consistency/conflict-source";
import {
  changedDecisionIds,
  consistencyStateOf,
} from "@/features/consistency/consistency-freshness";
import { buildDecisionSet, decisionSetVersion } from "@/features/consistency/decision-set";
import { groupConflicts } from "@/features/consistency/open-conflicts";
import { explicitConflicts } from "@/features/consistency/rules";
import { asId, buildConflict, buildJob, buildQuestion } from "./builders";

const Q1 = "question:question-1";
const Q2 = "question:question-2";
const second = buildQuestion({ id: asId("question-2"), decisionMarkdown: "Treneris moka." });

describe("buildDecisionSet", () => {
  const { text, sources } = buildDecisionSet([
    buildQuestion({ title: "PAVADINIMAS", bodyMarkdown: "KLAUSIMO TEKSTAS" }),
    buildQuestion({ id: asId("q2"), status: "open", decisionMarkdown: null }),
    buildQuestion({ id: asId("q3"), status: "cancelled", decisionMarkdown: "SENAS" }),
    second,
  ]);

  test("holds exactly the accepted decisions with their labels", () => {
    expect(text).toBe("[Q1] Programėlė skirta pradedantiesiems.\n\n[Q2] Treneris moka.");
  });

  test("maps labels back to stored sources", () => {
    expect(parseSource(sources.get("Q2") ?? "")).toEqual({ kind: "question", id: "question-2" });
    expect(sources.has("D")).toBeFalse();
    expect(parseSource("nonsense")).toEqual({ kind: "unknown" });
  });
});

describe("planConflicts", () => {
  const found = {
    statementA: "Programėlė nemokama",
    statementB: "Programėlė kainuoja 5 €",
    sourceA: Q2,
    sourceB: Q1,
    isUncertain: false,
  };

  test("adds a new conflict once", () => {
    const mirrored = {
      ...found,
      statementA: found.statementB,
      statementB: found.statementA,
      sourceA: found.sourceB,
      sourceB: found.sourceA,
    };
    expect(planConflicts([], [found, mirrored]).added).toEqual([found]);
  });

  test("does not offer a dismissed conflict again", () => {
    const dismissed = buildConflict({ ...found, isUncertain: 0, status: "dismissed" });
    expect(planConflicts([dismissed], [found])).toEqual({
      added: [],
      solvedIds: [],
      confirmedIds: [],
    });
  });

  test("closes an open conflict that no longer exists", () => {
    expect(planConflicts([buildConflict()], []).solvedIds).toEqual([asId("conflict-1")]);
  });

  test("keeps an old conflict about the description as it is", () => {
    const old = buildConflict({ sourceA: "description" });
    expect(planConflicts([old], []).solvedIds).toEqual([]);
  });

  test("a sure finding confirms an earlier question to verify", () => {
    expect(planConflicts([buildConflict({ isUncertain: 1 })], [found])).toEqual({
      added: [],
      solvedIds: [],
      confirmedIds: [asId("conflict-1")],
    });
  });
});

describe("groupConflicts", () => {
  const questions = [buildQuestion(), second];
  const groupOf = (conflict: ReturnType<typeof buildConflict>, rows = questions) =>
    Object.entries(groupConflicts([conflict], rows)).find(([, group]) => group.length > 0)?.[0];

  test("only two accepted decisions make an open contradiction", () => {
    expect(groupOf(buildConflict())).toBe("open");
    expect(groupOf(buildConflict({ sourceA: "description" }))).toBe("closed");
    expect(groupOf(buildConflict({ sourceA: "glossary:term-1" }))).toBe("closed");
    expect(groupOf(buildConflict(), [second])).toBe("closed");
  });

  test("an unsure finding and an unknown source only ask to verify", () => {
    expect(groupOf(buildConflict({ isUncertain: 1 }))).toBe("toVerify");
    expect(groupOf(buildConflict({ sourceA: "unverified" }))).toBe("toVerify");
  });
});

describe("the last check", () => {
  const BEFORE = "2026-01-02T10:00:00.000Z";
  const CHECKED = "2026-01-03T10:00:00.000Z";
  const AFTER = "2026-01-04T10:00:00.000Z";
  const questions = [buildQuestion()];
  const record: ContradictionsRecord = {
    check: "contradictions",
    rules: CHECK_RULES,
    version: decisionSetVersion(questions),
    findings: [],
    excluded: 0,
    toVerify: 0,
    isRepeated: false,
    isUnstable: false,
  };
  const job = buildJob({
    jobKind: "consistency",
    status: "done",
    startedAt: asId(CHECKED),
    resultJson: JSON.stringify(record),
  });

  test("is missing until a check finishes", () => {
    expect(consistencyStateOf(questions, [])).toBe("unchecked");
    expect(consistencyStateOf(questions, [{ ...job, status: "failed" }])).toBe("unchecked");
  });

  test("covers the decisions until one of them changes", () => {
    const changed = [buildQuestion({ decisionMarkdown: "Kitaip." })];
    expect(consistencyStateOf(questions, [job])).toBe("fresh");
    expect(consistencyStateOf(changed, [job])).toBe("outdated");
  });

  test("does not count when an older version of the app made it", () => {
    expect(consistencyStateOf(questions, [{ ...job, resultJson: null }])).toBe("outdated");
  });

  test("finds only the decisions made after it", () => {
    const rows = [
      buildQuestion({ id: asId("old"), resolvedAt: asId(BEFORE) }),
      buildQuestion({ id: asId("new"), resolvedAt: asId(AFTER) }),
      buildQuestion({ id: asId("open"), status: "open", resolvedAt: null }),
    ];
    expect(changedDecisionIds(rows, [job])).toEqual(["new"]);
    expect(changedDecisionIds(rows, [])).toEqual([]);
  });
});

test("conflicting assignments are detected before model review", () => {
  const set = buildDecisionSet([
    buildQuestion({ decisionMarkdown: "Paskyra: taip" }),
    buildQuestion({ id: asId("question-2"), decisionMarkdown: "Paskyra: ne" }),
  ]);
  expect(explicitConflicts(set)).toEqual([
    { statementA: "Paskyra: taip", statementB: "Paskyra: ne", sourceA: Q1, sourceB: Q2 },
  ]);
});
