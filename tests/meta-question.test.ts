import { describe, expect, test } from "bun:test";
import { buildIdeaContext, resolvedQuestions } from "@/features/ai/idea-context";
import { decisionSetVersion } from "@/features/consistency/decision-set";
import { isMetaQuestion, questionRole } from "@/features/questions/meta-question";
import { buildIdea, buildQuestion } from "./builders";

describe("isMetaQuestion", () => {
  test.each([
    "Kas jau nuspręsta?",
    "Kokie sprendimai jau priimti?",
    "Kokie sprendimai iki šiol priimti dėl šios idėjos?",
    "Kiek sprendimų priimta?",
    "Kokia dabartinė sprendimų būsena?",
    "Ar jau priimta sprendimų?",
    "Sprendimų santrauka",
    "Kokia šios idėjos eiga?",
    "What decisions have been made so far?",
    "What has been decided so far?",
    "What is the current status of the decisions?",
    "Have any decisions been made yet?",
    "Decision status",
    "Kokia žodyno būsena?",
    "Ar žodynas jau užpildytas?",
    "Kokia įgyvendinimo būsena?",
    "What is the glossary status?",
    "What is the current implementation status?",
  ])("the title „%s“ asks about the work", (title) => {
    expect(isMetaQuestion({ title })).toBeTrue();
  });

  test.each([
    "Kas mato sprendimų būseną?",
    "Kokius sprendimus gali priimti administratorius?",
    "Kokie sprendimai priimami automatiškai?",
    "Kokia užsakymo būsena rodoma klientui?",
    "Ar rodyti, kiek klausimų liko?",
    "Kokia produkto būsena matoma sandėlyje?",
    "Kas nuspręsta rodyti pirmame puslapyje?",
    "Which decisions need two approvals?",
    "Kas mato žodyno būseną?",
    "Kokia užsakymo įgyvendinimo būsena rodoma?",
    "Who sees the implementation status?",
    "What status does a new order get?",
    "",
  ])("the title „%s“ asks about the product", (title) => {
    expect(isMetaQuestion({ title })).toBeFalse();
  });

  test.each([
    "No decisions have been made yet.",
    "no decisions have been made yet",
    "There are no decisions yet. The idea is new.",
    "Sprendimų dar nepriimta.",
    "Kol kas nėra jokių priimtų sprendimų",
    "Dar nepriimtas nė vienas sprendimas.",
  ])("the decision „%s“ only reports a state", (decisionMarkdown) => {
    expect(isMetaQuestion({ title: "Kokia kryptis?", decisionMarkdown })).toBeTrue();
  });

  test.each([
    "No decisions are made automatically; an admin approves each one.",
    "Sprendimas dar nepriimtas.",
    "Sprendimų istorijos nėra.",
    "Nėra paskyrų.",
    null,
  ])("the decision „%s“ stays a product decision", (decisionMarkdown) => {
    expect(isMetaQuestion({ title: "Kokia kryptis?", decisionMarkdown })).toBeFalse();
  });
});

describe("a decision that does not answer its question", () => {
  const title = "Kokia dabartinė sprendimų būsena?";
  const decisionMarkdown = "Užrašai saugomi naršyklės IndexedDB duomenų bazėje.";
  const mismatched = buildQuestion({ title, decisionMarkdown });

  test("is flagged and takes no part in the decision set", () => {
    expect(questionRole(mismatched)).toBe("mismatched");
    expect(resolvedQuestions([mismatched])).toEqual([]);
  });
  test("counts after the user confirms it", () => {
    const confirmed = { ...mismatched, decisionRole: "product" as const };
    expect(resolvedQuestions([confirmed])).toEqual([confirmed]);
  });
  test.each(["Visi sprendimai patvirtinti ir įrašyti.", "Beveik baigta", ""])(
    "the status report „%s“ stays a meta answer",
    (report) => expect(questionRole({ title, decisionMarkdown: report })).toBe("meta"),
  );
});

describe("a stored meta decision", () => {
  const real = buildQuestion();
  const meta = buildQuestion({
    title: "Kokie sprendimai jau priimti?",
    decisionMarkdown: "No decisions have been made yet.",
  });

  test("is not in the decision set", () => {
    expect(resolvedQuestions([meta, real])).toEqual([real]);
  });
  test("does not reach the precise description, neither as a decision nor as a topic", () => {
    const context = buildIdeaContext({ idea: buildIdea(), questions: [meta, real], glossary: [] });
    expect(context).not.toContain("No decisions");
    expect(context).toContain(real.decisionMarkdown!);
  });
  test("does not make a confirmed description out of date when the user cancels it", () => {
    const cancelled = { ...meta, status: "cancelled" as const };
    expect(decisionSetVersion([meta, real])).toBe(decisionSetVersion([cancelled, real]));
  });
});
