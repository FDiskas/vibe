import { describe, expect, test } from "bun:test";
import { parseFindings, planFindingsImport } from "@/features/verification/findings";
import {
  buildCombinedFixPrompt,
  buildTestingPrompt,
  sortVerificationItems,
} from "@/features/verification/prompts";
import { asId, buildIdea, buildItem, buildQuestion, buildTerm } from "./builders";

const finding = (title: string) => ({
  title,
  detail: "nauja",
  fixPrompt: "pataisyk",
});

describe("planFindingsImport", () => {
  test("updates an item whose title differs only in case, spaces and punctuation", () => {
    const plan = planFindingsImport([buildItem()], [finding("  MYGTUKAS   neveikia! ")]);
    expect(plan.added).toEqual([]);
    expect(plan.updated.map(({ id }) => id)).toEqual([asId("item-1")]);
  });
  test("imports a title that repeats in one file only once", () => {
    expect(planFindingsImport([], [finding("Klaida"), finding("klaida.")]).added).toHaveLength(1);
  });
  test("a done problem that is found again waits again", () => {
    const plan = planFindingsImport(
      [buildItem({ status: "done" })],
      [finding("Mygtukas neveikia")],
    );
    expect(plan.updated[0]?.status).toBe("waiting");
  });
  test("a rejected problem stays rejected", () => {
    const plan = planFindingsImport(
      [buildItem({ status: "rejected" })],
      [finding("Mygtukas neveikia")],
    );
    expect(plan.updated[0]?.status).toBe("rejected");
  });
});

describe("parseFindings", () => {
  test("reads JSON inside a code fence", () => {
    expect(parseFindings('```json\n{"findings":[{"title":"A"}]}\n```')).toEqual({
      findings: [{ title: "A", detail: "", fixPrompt: "" }],
    });
  });
  test("reads a bare list", () => {
    expect(parseFindings('[{"title":"A"},{"title":"B"}]')).toMatchObject({
      findings: [{}, {}],
    });
  });
  test.each(["", "labas", '{"findings":[{"title":" "}]}', '{"kita":1}'])(
    "explains bad input: %s",
    (text) => {
      expect(parseFindings(text)).toHaveProperty("problem");
    },
  );
});

test("waiting items are on top and done items at the end", () => {
  const statuses = sortVerificationItems([
    buildItem({ status: "done", position: "a0" }),
    buildItem({ status: "rejected", position: "a1" }),
    buildItem({ status: "waiting", position: "a2" }),
  ]).map(({ status }) => status);
  expect(statuses).toEqual(["waiting", "rejected", "done"]);
});

test("the combined prompt numbers waiting items and excludes the rest", () => {
  const prompt = buildCombinedFixPrompt([
    buildItem({ title: "Antras", position: "a1", fixPromptMarkdown: "" }),
    buildItem({ title: "Pirmas" }),
    buildItem({ title: "ATLIKTAS", status: "done" }),
    buildItem({ title: "ATMESTAS", status: "rejected" }),
  ]);
  expect(prompt).toBe(
    "1. Pirmas\n\nSutvarkyk mygtuką „Pradėti“.\n\n2. Antras\n\nPaspaudus nieko nevyksta.",
  );
});

test("the testing prompt holds the URL, decisions and glossary without cancelled questions", () => {
  const prompt = buildTestingPrompt(
    {
      idea: buildIdea({
        acceptedPromptMarkdown: "PASENĘS",
        acceptedPromptStale: 1,
      }),
      questions: [buildQuestion(), buildQuestion({ status: "cancelled", title: "ATŠAUKTAS" })],
      glossary: [buildTerm()],
    },
    "https://example.com",
  );
  for (const part of ["https://example.com", "pradedantiesiems", "Planas", "44px", '"findings"']) {
    expect(prompt).toContain(part);
  }
  expect(prompt).not.toContain("ATŠAUKTAS");
  expect(prompt).not.toContain("PASENĘS");
});
