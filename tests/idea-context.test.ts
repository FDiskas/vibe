import { describe, expect, test } from "bun:test";
import { buildCompactContext, buildIdeaContext } from "@/features/ai/idea-context";
import { withSchemaOnce } from "@/features/ai/schema-prompt";
import { shortenText } from "@/lib/text";
import { asId, buildIdea, buildQuestion, buildTerm } from "./builders";

describe("shortenText", () => {
  test.each([
    ["Trumpas.", 20, "Trumpas."],
    ["Pirmas sakinys. Antras sakinys.", 20, "Pirmas sakinys. …"],
    ["Vienas ilgas sakinys be taško", 15, "Vienas ilgas…"],
    ["Kaina 1.5 euro už valandą", 12, "Kaina 1.5…"],
    ["Nepertraukiamas", 5, "Neper…"],
    ["Lygiai", 6, "Lygiai"],
  ])("%s at %d", (text, limit, expected) => {
    expect(shortenText(text, limit)).toBe(expected);
  });
});

describe("the compact context", () => {
  const long = `Pirmas sakinys.\n${"Ilgas paaiškinimas. ".repeat(40)}`;
  const decided = buildQuestion({ decisionMarkdown: long });
  const related = buildQuestion({
    id: asId("question-2"),
    title: "Susijęs?",
    decisionMarkdown: long,
  });
  const open = buildQuestion({
    id: asId("question-3"),
    title: "Atviras?",
    status: "open",
    decisionMarkdown: null,
  });
  const input = { idea: buildIdea(), questions: [decided, related, open], glossary: [buildTerm()] };
  const text = buildCompactContext({ ...input, related: [related] });
  const lineOf = (title: string) => text.split("\n").filter((line) => line.includes(title));

  test("has one line for each decision, and the related one is first and longer", () => {
    const [first, second] = [lineOf("Susijęs?"), lineOf(decided.title)];
    expect([first.length, second.length]).toEqual([1, 1]);
    expect(first[0]!.length).toBeGreaterThan(second[0]!.length);
    expect(text.indexOf("Susijęs?")).toBeLessThan(text.indexOf(decided.title));
  });
  test("names an open question once, with its status", () => {
    expect(lineOf("Atviras?")).toEqual(["- [open] Atviras?"]);
  });
  test("names the terms without definitions, unlike the full context", () => {
    const { term, definitionMarkdown } = buildTerm();
    expect(text).toContain(term);
    expect(text).not.toContain(definitionMarkdown);
    expect(buildIdeaContext(input)).toContain(definitionMarkdown);
  });
});

describe("withSchemaOnce, also for the stored prompt of an older version", () => {
  const output = { name: "a", schema: { type: "object", title: "NEW" } };
  const capabilities = { webSearch: false, structuredOutput: true, vision: false };
  const old =
    'Rules.\n\nAnswer with one JSON object only, without a code fence. It must match this JSON Schema:\n{"title":"OLD"}';
  test("the text copy goes away when the provider enforces the schema", () => {
    expect(withSchemaOnce(old, { output, capabilities })).toBe("Rules.");
  });
  test("one text copy stays when nothing enforces it", () => {
    const system = withSchemaOnce(old, {
      output,
      capabilities: { ...capabilities, structuredOutput: false },
    });
    expect([system.includes("NEW"), system.includes("OLD")]).toEqual([true, false]);
  });
});
