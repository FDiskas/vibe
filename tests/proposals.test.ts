import { describe, expect, test } from "bun:test";
import { buildReport, NO_SEARCH_NOTE } from "@/features/analysis/analysis-job";
import { planGlossaryMerge } from "@/features/glossary/glossary-store";
import {
  decisionsKeyOf,
  isPreciseConfirmed,
  isRejectedBefore,
} from "@/features/proposals/proposal-store";
import { diffLines } from "@/lib/diff";
import { buildProposal, buildQuestion, buildTerm } from "./builders";

test("a rejected proposal is recognised and not offered again", () => {
  const rejected = buildProposal({ status: "rejected" });
  expect(isRejectedBefore([rejected], "description", "naujas  APRAŠYMAS.")).toBe(true);
  expect(isRejectedBefore([rejected], "precise", "Naujas aprašymas")).toBe(false);
});

test("the decisions key changes only with a decision", () => {
  const key = decisionsKeyOf([buildQuestion()]);
  expect(decisionsKeyOf([buildQuestion({ title: "Kitas pavadinimas" })])).toBe(key);
  expect(decisionsKeyOf([buildQuestion({ decisionMarkdown: "Kitaip" })])).not.toBe(key);
});

test("a precise description is confirmed only for the current decisions", () => {
  const questions = [buildQuestion()];
  const accepted = buildProposal({
    kind: "precise",
    status: "accepted",
    decisionsKey: decisionsKeyOf(questions),
  });
  expect(isPreciseConfirmed([accepted], questions)).toBe(true);
  expect(isPreciseConfirmed([accepted], [buildQuestion({ decisionMarkdown: "Kitas" })])).toBe(
    false,
  );
  expect(isPreciseConfirmed([{ ...accepted, status: "pending" }], questions)).toBe(false);
});

test("the diff marks changed lines and ignores empty ones", () => {
  expect(diffLines("a\n\nb\nc", "a\nx\nc")).toEqual([
    { kind: "same", text: "a" },
    { kind: "removed", text: "b" },
    { kind: "added", text: "x" },
    { kind: "same", text: "c" },
  ]);
});

describe("planGlossaryMerge", () => {
  test("adds a new term and updates an AI term", () => {
    const plan = planGlossaryMerge(
      [buildTerm()],
      [
        { term: "planas", definition: "Kita." },
        { term: "Tempas", definition: "Minutės kilometrui." },
      ],
    );
    expect(plan.added).toEqual([{ term: "Tempas", definition: "Minutės kilometrui." }]);
    expect(plan.changed.map(({ definition }) => definition)).toEqual(["Kita."]);
  });
  test("never overwrites a term of the user", () => {
    const plan = planGlossaryMerge(
      [buildTerm({ source: "manual" })],
      [{ term: "Planas", definition: "Kita." }],
    );
    expect(plan).toEqual({ added: [], changed: [] });
  });
});

test("a report without web search says so", () => {
  const analysis = { report: "Tinka.", missingFromDescription: ["Kaina"] };
  expect(buildReport(analysis, false)).toStartWith(NO_SEARCH_NOTE);
  expect(buildReport(analysis, true)).toBe("Tinka.\n\n## Trūksta aprašyme\n\n- Kaina");
});
