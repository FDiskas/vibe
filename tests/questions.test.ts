import { describe, expect, test } from "bun:test";
import type { Idea, Question } from "@/db/rows";
import {
  acceptedMarkChanges,
  findAcceptedComment,
  sortQuestions,
} from "@/features/questions/question-flow";
import {
  acceptSuggestedQuestion,
  addQuestion,
  rejectSuggestedQuestion,
  suggestQuestions,
} from "@/features/questions/question-store";
import { asId, buildIdea, buildQuestion } from "./builders";
import { createMemoryDb } from "./memory-db";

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

const openStore = () => createMemoryDb({ idea: [buildIdea({ status: "ready" })], question: [] });

const readState = ({ read: readRows }: ReturnType<typeof openStore>) => ({
  status: readRows<Idea>("idea")[0]!.status,
  questions: readRows<Question>("question").map(({ title, status }) => ({ title, status })),
});

describe("a new question of the user", () => {
  test("moves the idea back, and lets it go on again without a new decision", async () => {
    const idea = buildIdea({ status: "ready", settledKey: "earlier" });
    const { db, read } = createMemoryDb({ idea: [idea], question: [] });
    await addQuestion(db, idea.id, { title: "Kas moka?", bodyMarkdown: "" });
    expect(read<Idea>("idea")[0]).toMatchObject({ status: "questions", settledKey: null });
  });
  test("leaves the idea where it is when it asks about the work itself", async () => {
    const store = openStore();
    await addQuestion(store.db, asId("idea-1"), {
      title: "Kokie sprendimai jau priimti?",
      bodyMarkdown: "",
    });
    expect(readState(store).status).toBe("ready");
  });
});

describe("a suggested question", () => {
  const TITLE = "Kaip gauti licenciją?";
  const suggest = async () => {
    const store = openStore();
    await suggestQuestions(store.db, asId("idea-1"), [{ title: TITLE, bodyMarkdown: "" }]);
    return { store, question: store.read<Question>("question")[0]! };
  };

  test("does not move the idea", async () => {
    const { store } = await suggest();
    expect(readState(store)).toEqual({
      status: "ready",
      questions: [{ title: TITLE, status: "suggested" }],
    });
  });
  test("moves the idea to its questions when the user accepts it", async () => {
    const { store, question } = await suggest();
    await acceptSuggestedQuestion(store.db, question);
    expect(readState(store)).toEqual({
      status: "questions",
      questions: [{ title: TITLE, status: "open" }],
    });
  });
  test("changes nothing when the user rejects it, and does not come back", async () => {
    const { store, question } = await suggest();
    rejectSuggestedQuestion(store.db, question);
    await suggestQuestions(store.db, asId("idea-1"), [{ title: TITLE, bodyMarkdown: "" }]);
    expect(readState(store)).toEqual({
      status: "ready",
      questions: [{ title: TITLE, status: "cancelled" }],
    });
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
