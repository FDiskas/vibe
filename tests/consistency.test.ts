import { describe, expect, test } from "bun:test";
import { planConflicts } from "@/features/consistency/conflict-plan";
import { buildConsistencyContext, parseSource } from "@/features/consistency/consistency-context";
import { asId, buildConflict, buildIdea, buildQuestion, buildTerm } from "./builders";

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
