import { describe, expect, test } from "bun:test";
import type { Question } from "@/db/rows";
import type { AiTask } from "@/features/ai/run-ai-task";
import type { JobContext } from "@/features/jobs/job-runner";
import { generateBatch } from "@/features/questions/batch-job";
import { generateQuestion } from "@/features/questions/question-jobs";
import { buildIdea } from "./builders";
import { withFakeProvider } from "./fake-provider";
import { createMemoryDb } from "./memory-db";

const META = "Kokie sprendimai jau priimti?";
const PRODUCT = "Kas gali kviesti narius?";

const OPTIONS = {
  options: [
    { label: "Tik autorius", tradeOff: "Saugiau, bet lėčiau", decision: "Kviečia tik autorius." },
    { label: "Visi nariai", tradeOff: "Greičiau, bet gali prisirinkti svetimų", decision: "Visi." },
  ],
  recommended: "Tik autorius",
  why: "Grupės mažos.",
};

/** Applies the check and the cleanup of a task to a scripted answer, as the runner does. */
const answerWith = (answer: object) => {
  const dropped: string[] = [];
  const ask = async (task: AiTask<never>) => {
    const problem = task.check?.(answer as never);
    if (problem) throw new Error(problem);
    const cleaned = task.clean?.(answer as never);
    dropped.push(...(cleaned?.dropped ?? []));
    return cleaned?.value ?? answer;
  };
  return { ask: ask as unknown as JobContext["ask"], dropped };
};

const run = async (handler: typeof generateBatch, answer: object) => {
  const { db, read } = createMemoryDb({ idea: [buildIdea()] });
  const { ask, dropped } = answerWith(answer);
  const context = { db, ask, ideaId: buildIdea().id, targetId: null } as unknown as JobContext;
  // The context of the questions reads the caches of the page.
  const { result } = await withFakeProvider([{}], async () => handler(context));
  return { result, dropped, titles: read<Question>("question").map(({ title }) => title) };
};

describe("a generated question about the state of the decisions", () => {
  test("is left out of a set, and the others stay", async () => {
    const { titles, dropped } = await run(generateBatch, {
      questions: [
        { title: META, body: "", ...OPTIONS },
        { title: PRODUCT, body: "", ...OPTIONS },
      ],
    });
    expect(titles).toEqual([PRODUCT]);
    expect(dropped).toEqual([`meta question: ${META}`]);
  });
  test("is refused when it is the only one", async () => {
    const { titles, result } = await run(generateQuestion, {
      question: { title: META, body: "", suggestedDecision: "" },
      glossary: [],
    });
    expect(result.status).toBe("rejected");
    expect(titles).toEqual([]);
  });
});
