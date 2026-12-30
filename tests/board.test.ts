import { describe, expect, test } from "bun:test";
import { orderCards, waitingIdeas } from "@/features/board/board-order";
import { titleFromText } from "@/features/board/idea-title";
import { nameIdea } from "@/features/board/title-job";
import type { JobContext } from "@/features/jobs/job-runner";
import type { Idea } from "@/db/rows";
import { buildIdea, buildJob, buildQuestion, cardOf } from "./builders";
import { createMemoryDb } from "./memory-db";

const open = buildQuestion({ status: "open", decisionMarkdown: null, resolvedAt: null });

const summaryOf = (waiting: string) => (id: string) =>
  ({ next: { label: "", turn: waiting.includes(id) ? "user" : "amber" } }) as const;

const askTitle = async () => ({ title: "„Bėgimo planas“." });
const nameWith = async (idea: Idea) => {
  const { db, read } = createMemoryDb({ idea: [idea] });
  await nameIdea({ db, ideaId: idea.id, ask: askTitle } as unknown as JobContext);
  return read<Idea>("idea")[0]!.title;
};

describe("a card", () => {
  const idea = buildIdea({ status: "questions" });

  test("names the next step and waits for the user while a question is open", () => {
    const card = cardOf({
      idea,
      questions: [buildQuestion({ position: "Zz" }), { ...open, position: "a1" }],
    });
    expect(card).toMatchObject({
      next: { label: "Atsakyti į klausimą", turn: "user" },
      stage: "Atsakyta klausimų: 1",
    });
  });
  test("tells that Amber works while the next question is on its way", () => {
    const job = buildJob({ jobKind: "question-generation", status: "running" });
    expect(cardOf({ idea, questions: [buildQuestion()], jobs: [job] }).next.turn).toBe("amber");
  });
  test("asks nothing for a finished idea", () => {
    expect(cardOf({ idea: buildIdea({ status: "done" }) }).next.turn).toBe("nobody");
  });
});

describe("the order of the cards", () => {
  const ideas = [
    { id: "a", position: "a0", status: "questions" },
    { id: "b", position: "a1", status: "questions" },
    { id: "c", position: "a2", status: "ready" },
  ] as unknown as Idea[];

  test("puts the ones that wait for the user first and keeps the own order inside", () => {
    expect(orderCards(ideas, summaryOf("bc")).map(({ id }) => String(id))).toEqual(["b", "c", "a"]);
  });
  test("offers the idea that is closest to its end as the next one", () => {
    expect(waitingIdeas(ideas, summaryOf("abc")).map(({ id }) => String(id))).toEqual([
      "c",
      "a",
      "b",
    ]);
    expect(waitingIdeas(ideas, summaryOf(""))).toEqual([]);
  });
});

describe("the title of a new idea", () => {
  test.each([
    ["Bėgimo treneris. Jis sudaro planą.", "Bėgimo treneris"],
    ["  **Receptai** iš likučių\nAntra eilutė", "Receptai iš likučių"],
    ["", ""],
  ])("%j starts as %j", (text, title) => {
    expect(titleFromText(text)).toBe(title);
  });
  test("is never longer than a card can show", () => {
    expect(titleFromText("žodis ".repeat(40)).length).toBeLessThanOrEqual(61);
  });

  test("gets better words from Amber, but only while the user did not choose it", async () => {
    expect(await nameWith(buildIdea({ isTitleGenerated: 1 }))).toBe("Bėgimo planas");
    expect(await nameWith(buildIdea({ title: "Mano", isTitleGenerated: 0 }))).toBe("Mano");
  });
});
