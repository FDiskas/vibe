import { describe, test, expect } from "bun:test";
import { z } from "zod";
import {
  consistencyTask,
  resolveFindings,
  sourceLabel,
} from "@/features/consistency/consistency-answer";
import { buildConsistencyContext } from "@/features/consistency/consistency-context";
import { planConflicts, reviewReason } from "@/features/consistency/conflict-plan";
import { explicitConflicts } from "@/features/consistency/rules";
import { FIRST_ATTEMPT, runAiTask } from "@/features/ai/run-ai-task";
import { buildIdea, buildConflict, buildQuestion, buildTerm } from "./builders";

const statementA = "Rezervuoti galima be paskyros.";
const statementB = "Rezervuoja tik registruoti nariai.";
const internal = "Rezervuojant būtina paskyra.";
const context = buildConsistencyContext({
  idea: buildIdea({ descriptionMarkdown: statementA + "\n" + internal }),
  questions: [buildQuestion({ decisionMarkdown: statementB })],
  glossary: [buildTerm()],
});
const task = consistencyTask(context, { changed: ["Q1"], reviewed: [] });
const finding = { statementA, labelA: " [d] ", statementB, labelB: "[q1]" };

const answerWith = (conflicts: Array<typeof finding>, affectedLabels: string[] = []) => ({
  conflicts,
  affectedLabels,
});

describe("consistency citations", () => {
  test("provider receives only source codes that occur in the current idea", () => {
    const schema = JSON.stringify(z.toJSONSchema(task.schema));
    expect(schema.match(/"enum":\["D","Q1","G1"\]/g)).toHaveLength(2);
    expect(schema).not.toContain("Q2");
    expect(task.context).toContain("Changed labels: Q1");
    expect(sourceLabel(" [ q01 ] ")).toBe("Q1");
    expect(sourceLabel("Q1 and Q2")).not.toBe("Q1");
  });

  test("brackets, same-source contradictions and one unknown label do not lose other findings or spend a retry", async () => {
    let requests = 0;
    const result = await runAiTask(
      task,
      { ...FIRST_ATTEMPT, tier: "main" },
      {
        repeatsForFree: false,
        complete: async () => {
          requests++;
          return {
            text: JSON.stringify({
              conflicts: [
                finding,
                { ...finding, statementB: internal, labelB: "D" },
                { ...finding, statementB: "A source that does not exist", labelB: "Q42" },
              ],
              affectedLabels: ["[Q1]"],
            }),
          };
        },
      },
    );
    expect(requests).toBe(1);
    const found = resolveFindings(context, result.conflicts);
    expect(found[0]).toMatchObject({ sourceA: "description", sourceB: "question:question-1" });
    expect(reviewReason(found[0]!)).toBeNull();
    expect(found[1]).toMatchObject({ sourceA: "description", sourceB: "description" });
    expect(reviewReason(found[1]!)).toContain("tame pačiame");
    expect(found[2]?.sourceB).toBe("unverified");
    expect(reviewReason(found[2]!)).toContain("ranka");
    const plan = planConflicts([buildConflict({ sourceB: "glossary:term-1" })], found);
    expect(plan.solvedIds).toEqual([]);
    expect(plan.added).toHaveLength(3);
  });

  test("a self-conflict and stray labels are left out, and the rest of the answer stays", () => {
    const self = { ...finding, statementB: `${statementA} ` };
    expect(task.check(answerWith([self]))).toContain("same text");
    expect(task.check(answerWith([self, finding]))).toBeNull();
    expect(task.check(answerWith([]))).toBeNull();
    const { value, dropped } = task.clean(answerWith([self, finding], ["[q1]", "Q7", "G1"]));
    expect(value).toEqual(answerWith([finding], ["[q1]"]));
    expect(dropped).toEqual([
      `self-conflict:  [d]  / [q1]: ${statementA}`,
      "stray label: Q7",
      "stray label: G1",
    ]);
  });

  test("signs inside a quote keep two statements apart", () => {
    const below = { ...finding, statementA: "Kaina < 5", statementB: "Kaina > 5" };
    expect(task.check(answerWith([below]))).toBeNull();
  });

  test("the hints stay out of the text that decides about a stored answer", () => {
    expect(task.context).not.toBe(context.text);
    expect(task.cacheContext).toBe(context.text);
  });

  test("an exact quote can recover a wrong or repeated code, ambiguous matches cannot", () => {
    for (const labelB of ["Q9", "D", "[Q1, Q2]"]) {
      expect(resolveFindings(context, [{ ...finding, labelB }])[0]?.sourceB).toBe(
        "question:question-1",
      );
    }
    const duplicate = buildConsistencyContext({
      idea: buildIdea({ descriptionMarkdown: statementB }),
      questions: [buildQuestion({ decisionMarkdown: statementB })],
      glossary: [],
    });
    expect(resolveFindings(duplicate, [{ ...finding, labelB: "Q9" }])[0]?.sourceB).toBe(
      "unverified",
    );
  });

  test("distinct contradictions inside one source survive deduplication and dismissal", () => {
    const found = explicitConflicts("Paskyra: taip\nPaskyra: ne\nDydis: 3\nDydis: 4", [], []);
    expect(found).toHaveLength(2);
    const first = found[0]!;
    const mirror = { ...first, statementA: first.statementB, statementB: first.statementA };
    expect(planConflicts([], [...found, mirror]).added).toEqual(found);
    expect(planConflicts([buildConflict({ ...first, status: "dismissed" })], found).added).toEqual([
      found[1]!,
    ]);
  });
});
