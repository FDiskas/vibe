import { explicitConflicts } from "@/features/consistency/rules";
import { describe, expect, test } from "bun:test";
import { planConflicts } from "@/features/consistency/conflict-plan";
import { buildConsistencyContext, parseSource } from "@/features/consistency/consistency-context";
import {
  changedDecisionIds,
  consistencyStateOf,
} from "@/features/consistency/consistency-freshness";
import { asId, buildConflict, buildIdea, buildJob, buildQuestion, buildTerm } from "./builders";

describe("buildConsistencyContext", () => {
  const { text, sources } = buildConsistencyContext({
    idea: buildIdea(),
    glossary: [buildTerm()],
    questions: [
      buildQuestion(),
      buildQuestion({
        id: asId("q2"),
        status: "open",
        title: "ATVIRAS",
        decisionMarkdown: null,
      }),
      buildQuestion({
        id: asId("q3"),
        status: "cancelled",
        title: "ATŠAUKTAS",
        decisionMarkdown: "SENAS",
      }),
    ],
  });

  test("holds exactly the description, decided questions and glossary", () => {
    expect(text).toBe(
      "[D] Description:\nProgramėlė sudaro bėgimo planą.\n\n[Q1] Kas naudosis programėle?\nDecision: Programėlė skirta pradedantiesiems.\n\n[G1] Planas: Savaitės treniruočių sąrašas.",
    );
  });

  test("ignores transcripts even when a caller passes them", () => {
    const withComments = {
      ...buildQuestion(),
      comments: [{ bodyMarkdown: "SLAPTAS POKALBIS" }],
    };
    const context = buildConsistencyContext({
      idea: buildIdea(),
      glossary: [],
      questions: [withComments],
    });
    expect(context.text).not.toContain("SLAPTAS POKALBIS");
  });

  test("maps labels back to stored sources", () => {
    expect(parseSource(sources.get("Q1") ?? "")).toEqual({
      kind: "question",
      id: "question-1",
    });
    expect(parseSource(sources.get("D") ?? "")).toEqual({
      kind: "description",
    });
    expect(parseSource("nonsense")).toEqual({ kind: "unknown" });
  });
});

describe("planConflicts", () => {
  const found = {
    statementA: "a",
    statementB: "b",
    sourceA: "question:q2",
    sourceB: "description",
  };

  test("adds a new conflict once", () => {
    const mirrored = {
      ...found,
      sourceA: found.sourceB,
      sourceB: found.sourceA,
    };
    expect(planConflicts([], [found, mirrored]).added).toEqual([found]);
  });

  test("does not offer a dismissed conflict again", () => {
    const dismissed = buildConflict({ ...found, status: "dismissed" });
    expect(planConflicts([dismissed], [found])).toEqual({
      added: [],
      solvedIds: [],
    });
  });

  test("closes an open conflict that no longer exists", () => {
    expect(planConflicts([buildConflict()], []).solvedIds).toEqual([asId("conflict-1")]);
  });
});

describe("the last check", () => {
  const BEFORE = "2026-01-02T10:00:00.000Z";
  const CHECKED = "2026-01-03T10:00:00.000Z";
  const AFTER = "2026-01-04T10:00:00.000Z";
  const content = { idea: buildIdea(), questions: [buildQuestion()], glossary: [buildTerm()] };
  const job = buildJob({ jobKind: "consistency", status: "done", startedAt: asId(CHECKED) });

  test("is missing until a check finishes", () => {
    expect(consistencyStateOf(content, [])).toBe("unchecked");
    expect(consistencyStateOf(content, [{ ...job, status: "failed" }])).toBe("unchecked");
  });

  test("covers the idea until something changes", () => {
    const changed = { ...content, glossary: [buildTerm({ updatedAt: asId(AFTER) })] };
    expect(consistencyStateOf(content, [job])).toBe("fresh");
    expect(consistencyStateOf(changed, [job])).toBe("outdated");
  });

  test("finds only the decisions made after it", () => {
    const questions = [
      buildQuestion({ id: asId("old"), resolvedAt: asId(BEFORE) }),
      buildQuestion({ id: asId("new"), resolvedAt: asId(AFTER) }),
      buildQuestion({ id: asId("open"), status: "open", resolvedAt: null }),
    ];
    expect(changedDecisionIds(questions, [job])).toEqual(["new"]);
    expect(changedDecisionIds(questions, [])).toEqual([]);
  });
});

test("conflicting assignments are detected before model review", () => {
  const conflicts = explicitConflicts(
    "Paskyra: taip",
    [buildQuestion({ decisionMarkdown: "Paskyra: ne" })],
    [],
  );
  expect(conflicts).toEqual([
    {
      statementA: "Paskyra: taip",
      statementB: "Paskyra: ne",
      sourceA: "description",
      sourceB: "question:question-1",
    },
  ]);
});
