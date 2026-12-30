import { describe, test, expect } from "bun:test";
import { z } from "zod";
import {
  consistencyTask,
  resolveFindings,
  settledPairs,
  sourceLabel,
} from "@/features/consistency/consistency-answer";
import {
  hasUnknownSource,
  planConflicts,
  reviewReason,
} from "@/features/consistency/conflict-plan";
import { buildDecisionSet } from "@/features/consistency/decision-set";
import { explicitConflicts } from "@/features/consistency/rules";
import { FIRST_ATTEMPT, runAiTask } from "@/features/ai/run-ai-task";
import { asId, buildConflict, buildQuestion } from "./builders";

const statementA = "Rezervuoti galima be paskyros.";
const statementB = "Rezervuoja tik registruoti nariai.";
const internal = "Rezervuojant būtina paskyra.";
const Q1 = "question:q1";
const Q2 = "question:q2";
const set = buildDecisionSet([
  buildQuestion({ id: asId("q1"), decisionMarkdown: `${statementA}\n${internal}` }),
  buildQuestion({ id: asId("q2"), decisionMarkdown: statementB }),
]);
const task = consistencyTask(set, { changed: ["Q2"], settled: [] });
const finding = { statementA, labelA: " [q1] ", statementB, labelB: "[q2]" };
const surely = (cited: typeof finding) => ({ ...cited, confidence: 1 });

const answerWith = (conflicts: Array<typeof finding>, affectedLabels: string[] = []) => ({
  conflicts,
  affectedLabels,
});

describe("consistency citations", () => {
  test("provider receives only the labels of the current decisions", () => {
    const schema = JSON.stringify(z.toJSONSchema(task.schema));
    expect(schema.match(/"enum":\["Q1","Q2"\]/g)).toHaveLength(2);
    expect(task.context).toContain("Changed labels: Q2");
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
                { ...finding, statementB: internal, labelB: "Q1" },
                { ...finding, statementB: "A source that does not exist", labelB: "Q42" },
              ],
              affectedLabels: ["[Q2]"],
            }),
          };
        },
      },
    );
    expect(requests).toBe(1);
    const found = resolveFindings(set, result.conflicts);
    expect(found[0]).toMatchObject({ sourceA: Q1, sourceB: Q2, isUncertain: false });
    expect(reviewReason(found[0]!)).toBeNull();
    expect(found[1]).toMatchObject({ sourceA: Q1, sourceB: Q1 });
    expect(reviewReason(found[1]!)).toContain("tame pačiame");
    expect(found[2]?.sourceB).toBe("unverified");
    expect(hasUnknownSource(found[2]!)).toBeTrue();
    const plan = planConflicts([buildConflict({ sourceB: Q2 })], found);
    expect(plan.solvedIds).toEqual([]);
    expect(plan.added).toHaveLength(3);
  });

  test("a self-conflict and stray labels are left out, and the rest of the answer stays", () => {
    const self = { ...finding, statementB: `${statementA} ` };
    expect(task.check(answerWith([self]))).toContain("same text");
    expect(task.check(answerWith([self, finding]))).toBeNull();
    expect(task.check(answerWith([]))).toBeNull();
    const { value, dropped } = task.clean(answerWith([self, finding], ["[q1]", "Q7", "G1"]));
    expect(value).toEqual({ conflicts: [surely(finding)], affectedLabels: ["[q1]"] });
    expect(dropped).toEqual([
      `self-conflict:  [q1]  / [q2]: ${statementA}`,
      "stray label: Q7",
      "stray label: G1",
    ]);
  });

  test("signs inside a quote keep two statements apart", () => {
    const below = { ...finding, statementA: "Kaina < 5", statementB: "Kaina > 5" };
    expect(task.check(answerWith([below]))).toBeNull();
  });

  test("the hints stay out of the text that decides about a stored answer", () => {
    expect(task.context).not.toBe(set.text);
    expect(task.cacheContext).toBe(set.text);
  });

  test("an exact quote can recover a wrong or repeated code, ambiguous matches cannot", () => {
    for (const labelB of ["Q9", "Q1", "[Q1, Q2]"]) {
      expect(resolveFindings(set, [{ ...finding, labelB }])[0]?.sourceB).toBe(Q2);
    }
    const duplicate = buildDecisionSet([
      buildQuestion({ id: asId("q1"), decisionMarkdown: statementA }),
      buildQuestion({ id: asId("q2"), decisionMarkdown: statementB }),
      buildQuestion({ id: asId("q3"), decisionMarkdown: statementB }),
    ]);
    expect(resolveFindings(duplicate, [{ ...finding, labelB: "Q9" }])[0]?.sourceB).toBe(
      "unverified",
    );
  });

  test("a loose quote becomes the sentence of its decision", () => {
    const loose = { ...finding, statementA: "rezervuoti be paskyros", statementB: "tik nariai" };
    expect(resolveFindings(set, [loose])).toMatchObject([{ statementA, statementB }]);
  });

  test("distinct contradictions inside one decision survive deduplication and dismissal", () => {
    const decision = "Paskyra: taip\nPaskyra: ne\nDydis: 3\nDydis: 4";
    const found = explicitConflicts({ decisions: new Map([[Q1, decision]]) }).map((conflict) => ({
      ...conflict,
      isUncertain: false,
    }));
    expect(found).toHaveLength(2);
    const first = found[0]!;
    const mirror = { ...first, statementA: first.statementB, statementB: first.statementA };
    expect(planConflicts([], [...found, mirror]).added).toEqual(found);
    const dismissed = buildConflict({ ...first, isUncertain: 0, status: "dismissed" });
    expect(planConflicts([dismissed], found).added).toEqual([found[1]!]);
  });
});

describe("an unsure answer", () => {
  test.each([
    ["the finding", { conflicts: [{ ...finding, confidence: 0.3 }], affectedLabels: [] }],
    ["the whole answer", { ...answerWith([finding]), confidence: 0.3 }],
  ])("of %s is only a question to verify", (_, answer) => {
    expect(task.acceptsUnsure(answer)).toBeTrue();
    const { value } = task.clean(answer);
    expect(resolveFindings(set, value.conflicts)).toMatchObject([{ isUncertain: true }]);
  });
  test("without a finding does not count as a check", () => {
    expect(task.acceptsUnsure(answerWith([]))).toBeFalse();
  });
});

describe("settledPairs", () => {
  const settled = { statementA, statementB, sourceA: Q1, sourceB: Q2, status: "resolved" } as const;

  test("quotes only what the decisions still say", () => {
    const pairs = settledPairs(set, [
      settled,
      { ...settled, statementB: "Senas atmestas teiginys.", status: "dismissed" },
      { ...settled, sourceA: "description" },
      { ...settled, status: "open" },
    ]);
    expect(pairs).toEqual([`Q1 vs Q2 ("${statementA}" / "${statementB}")`, "Q1 vs Q2"]);
  });
});
