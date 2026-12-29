import { describe, expect, test } from "bun:test";
import {
  acceptedMarkChanges,
  expandedQuestionId,
  findAcceptedComment,
  nextQuestionStep,
  shouldMoveToReady,
  sortQuestions,
} from "@/features/questions/question-flow";
import { asId, buildQuestion } from "./builders";

const comment = (id: string, bodyMarkdown: string, isAcceptedDecision: 0 | 1 = 0) => ({
  id: asId<never>(id),
  bodyMarkdown,
  isAcceptedDecision,
});

test("unanswered questions come first, then the newest answers", () => {
  const sorted = sortQuestions([
    buildQuestion({ title: "senas", position: "a0" }),
    buildQuestion({ title: "naujas", position: "a1" }),
    buildQuestion({ title: "atviras", position: "a2", status: "open" }),
  ]);
  expect(sorted.map(({ title }) => title)).toEqual(["atviras", "naujas", "senas"]);
});

describe("expandedQuestionId", () => {
  const first = buildQuestion({ id: asId("first"), status: "open" });
  const second = buildQuestion({ id: asId("second"), status: "open" });
  const answered = buildQuestion({ id: asId("answered"), status: "resolved" });
  const all = [first, second, answered];

  test("starts with the first open question", () => {
    expect(expandedQuestionId(all, null)).toBe(first.id);
  });
  test("is null when nothing is open", () => {
    expect(expandedQuestionId([answered], null)).toBeNull();
    expect(expandedQuestionId([], null)).toBeNull();
  });
  test("keeps the choice of the user, also when all are closed", () => {
    expect(expandedQuestionId(all, { id: second.id, wasOpen: true })).toBe(second.id);
    expect(expandedQuestionId(all, { id: answered.id, wasOpen: false })).toBe(answered.id);
    expect(expandedQuestionId(all, { id: null, wasOpen: true })).toBeNull();
  });
  test("moves on to the next open question after an answer", () => {
    const decided = { ...first, status: "resolved" as const };
    expect(expandedQuestionId([second, decided], { id: first.id, wasOpen: true })).toBe(second.id);
  });
  test("a reopened question stays expanded", () => {
    const reopened = { ...answered, status: "open" as const };
    expect(expandedQuestionId([first, reopened], { id: answered.id, wasOpen: false })).toBe(
      answered.id,
    );
  });
  test("ignores a choice that no longer exists", () => {
    expect(expandedQuestionId([second], { id: first.id, wasOpen: true })).toBe(second.id);
  });
});

describe("nextQuestionStep", () => {
  test("waits while one question is open", () => {
    expect(nextQuestionStep("questions", [{ status: "resolved" }, { status: "open" }])).toBe(
      "answer-open-question",
    );
  });
  test("asks the next question when all are answered or cancelled", () => {
    expect(nextQuestionStep("questions", [{ status: "resolved" }, { status: "cancelled" }])).toBe(
      "generate-question",
    );
  });
  test.each(["idea", "ready", "analyzing", "implementing", "done", "cancelled"] as const)(
    "does nothing in status %s",
    (status) => {
      expect(nextQuestionStep(status, [])).toBe("none");
    },
  );
});

describe("shouldMoveToReady", () => {
  const ready = {
    ideaStatus: "questions",
    openQuestions: 0,
    aiFoundNoQuestion: true,
  } as const;
  test("moves when nothing serious is left", () => {
    expect(shouldMoveToReady(ready)).toBe(true);
  });
  test("stays when a question is open", () => {
    expect(shouldMoveToReady({ ...ready, openQuestions: 1 })).toBe(false);
  });
  test("stays when the user already moved the card", () => {
    expect(shouldMoveToReady({ ...ready, ideaStatus: "cancelled" })).toBe(false);
  });
  test("stays while the AI still has a question", () => {
    expect(shouldMoveToReady({ ...ready, aiFoundNoQuestion: false })).toBe(false);
  });
});

describe("accepted decision mark", () => {
  const comments = [
    comment("c1", "Tik suaugusiems."),
    comment("c2", "Kitas"),
    comment("c3", "**Tik suaugusiems**"),
  ];

  test("marks only the last matching comment", () => {
    expect(findAcceptedComment(comments, "Tik suaugusiems.")).toBe(asId("c3"));
  });
  test("removes the mark when the decision no longer matches", () => {
    const marked = [comment("c1", "Tik suaugusiems.", 1)];
    expect(acceptedMarkChanges(marked, "Visiems")).toEqual([{ id: asId("c1"), isAccepted: false }]);
  });
  test("an empty decision marks nothing", () => {
    expect(findAcceptedComment([comment("c1", "")], null)).toBeNull();
  });
});
