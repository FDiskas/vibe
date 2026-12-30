import { describe, expect, test } from "bun:test";
import type { Idea, Question } from "@/db/rows";
import { splitReport } from "@/features/analysis/findings";
import { adviseOnConflict } from "@/features/consistency/conflict-advice";
import { describeRoundedPrice, describeSpent } from "@/features/costs/rounded-price";
import { buildContent, withoutMarkdown } from "@/features/export/export-content";
import { checkOptions, toStoredOptions } from "@/features/questions/options-answer";
import {
  choicesOf,
  hasChoices,
  optionOfDecision,
  recommendedOption,
} from "@/features/questions/question-options";
import { saveAnswer } from "@/features/questions/save-answer";
import { tierOfPreset } from "@/features/routing/quality";
import { parseFindings } from "@/features/verification/findings";
import { isVerificationComplete } from "@/features/verification/completion";
import { asId, buildConflict, buildIdea, buildItem, buildQuestion } from "./builders";
import { createMemoryDb } from "./memory-db";

const option = (label: string) => ({ label, tradeOff: `${label}: kaina`, decision: `${label}.` });
const STORED = {
  options: [option("Tik nariai"), option("Visi")],
  recommended: "Tik nariai",
  why: "Mažiau šiukšlių",
};
const open = (changes: Partial<Question> = {}) =>
  buildQuestion({ status: "open", decisionMarkdown: null, resolvedAt: null, ...changes });

describe("the choices of a question", () => {
  test("come from the stored options with one recommendation", () => {
    const choices = choicesOf(open({ optionsJson: JSON.stringify(STORED) }));
    expect(choices.options.map(({ label, recommendation }) => [label, recommendation])).toEqual([
      ["Tik nariai", "Mažiau šiukšlių"],
      ["Visi", null],
    ]);
  });
  test("of an older question come out of its text", () => {
    const bodyMarkdown =
      "Kas gali rašyti?\n\n- **Tik nariai**: mažiau šiukšlių\n- **Visi**: daugiau srauto";
    const choices = choicesOf(
      open({ bodyMarkdown, suggestedDecisionMarkdown: "Rašo tik nariai." }),
    );
    expect(choices.body).toBe("Kas gali rašyti?");
    expect(choices.options.map(({ label }) => label)).toEqual(["Tik nariai", "Visi"]);
    expect(recommendedOption(choices)?.decision).toBe("Rašo tik nariai.");
  });
  test("take a newer suggestion as the recommended card", () => {
    const question = open({
      optionsJson: JSON.stringify(STORED),
      suggestedDecisionMarkdown: "Rašo nariai ir svečiai.",
    });
    expect(recommendedOption(choicesOf(question))?.decision).toBe("Rašo nariai ir svečiai.");
  });
  test("mark the current decision when it is changed", () => {
    const choices = choicesOf(open({ optionsJson: JSON.stringify(STORED) }));
    expect(optionOfDecision(choices, "visi")?.label).toBe("Visi");
    expect(optionOfDecision(choices, "Mano žodžiai")).toBeNull();
  });
  test.each([
    ["damaged", "{"],
    ["empty", null],
  ])("are missing when they are %s", (_, optionsJson) => {
    expect(hasChoices(open({ optionsJson, bodyMarkdown: "Kaip?" }))).toBeFalse();
  });
  test("of an answer always get a recommendation, also with a badly copied label", () => {
    expect(toStoredOptions({ ...STORED, recommended: "nežinia" }).recommended).toBe("Tik nariai");
    expect(checkOptions({ ...STORED, options: [option("Vienas")] })).not.toBeNull();
    expect(checkOptions(STORED)).toBeNull();
  });
});

const setUpQuestion = () =>
  createMemoryDb({
    idea: [buildIdea({ status: "questions" })],
    question: [open()],
    conflict: [],
  });

describe("an answer", () => {
  const recommended = {
    markdown: "Tik nariai.",
    source: "ai-suggested",
    isRecommended: true,
  } as const;

  test("remembers that the recommendation was taken as it was", async () => {
    const { db, read } = setUpQuestion();
    await saveAnswer(db, read<Question>("question")[0]!, recommended);
    expect(read<Question>("question")[0]).toMatchObject({
      status: "resolved",
      decisionMarkdown: "Tik nariai.",
      isRecommendationAccepted: 1,
    });
  });
  test("can be taken back", async () => {
    const { db, read } = setUpQuestion();
    const undo = await saveAnswer(db, read<Question>("question")[0]!, recommended);
    await undo();
    expect(read<Question>("question")[0]).toMatchObject({ status: "open", decisionMarkdown: null });
    expect(read<Idea>("idea")[0]!.status).toBe("questions");
  });
});

describe("the advice about a contradiction", () => {
  const questions = [
    buildQuestion({ id: asId("question-2"), title: "Kaina", resolvedAt: "2026-01-02T10:00:00Z" }),
    buildQuestion({ title: "Prieiga", resolvedAt: "2026-01-01T10:00:00Z" }),
  ];
  test("of the model wins", () => {
    const conflict = buildConflict({
      topic: "Kas moka",
      recommendedSide: "B",
      recommendedReason: "X",
    });
    expect(adviseOnConflict(conflict, questions)).toEqual({
      topic: "Kas moka",
      side: "B",
      why: "X",
    });
  });
  test("exists for an older one too, and names the topic", () => {
    expect(adviseOnConflict(buildConflict(), questions)).toMatchObject({
      topic: "Kaina ir Prieiga",
      side: "A",
    });
  });
});

describe("the result of a tester", () => {
  test("can be a plain list with ticks and fixes", () => {
    const text =
      "- [x] Prisijungimas veikia\n- [ ] Mygtukas dingsta\n  Tik telefone.\n  Pataisymas: pridėk tarpą";
    expect(parseFindings(text)).toEqual({
      findings: [
        { title: "Prisijungimas veikia", detail: "", fixPrompt: "", isDone: true },
        {
          title: "Mygtukas dingsta",
          detail: "Tik telefone.",
          fixPrompt: "pridėk tarpą",
          isDone: false,
        },
      ],
    });
  });
  test("completes the check only when every item has an answer", () => {
    expect(isVerificationComplete([])).toBeFalse();
    expect(isVerificationComplete([buildItem()])).toBeFalse();
    expect(isVerificationComplete([buildItem({ status: "done" })])).toBeTrue();
  });
});

describe("the parts of a report", () => {
  test("follow its headings, and a heading in code is none", () => {
    const parts = splitReport("Įvadas.\n\n## Rizikos\n\nMažos.\n\n```\n# ne antraštė\n```");
    expect(parts.map(({ title }) => title)).toEqual([null, "Rizikos"]);
  });
});

describe("the export", () => {
  const input = {
    idea: buildIdea({ descriptionMarkdown: "Tekstas." }),
    questions: [buildQuestion()],
    glossary: [],
    images: [],
  };
  test("of the decisions holds each question with its answer", () => {
    expect(buildContent("decisions", input)).toBe(
      "# Bėgimo treneris\n\n## Kas naudosis programėle?\n\nProgramėlė skirta pradedantiesiems.\n",
    );
  });
  test("as plain text loses the marks, but no words", () => {
    expect(withoutMarkdown("## Kaina\n\n**5 €** ir [nuoroda](https://a.lt)")).toBe(
      "Kaina\n\n5 € ir nuoroda (https://a.lt)",
    );
  });
});

describe("a price for people", () => {
  test.each([
    [null, "kaina nežinoma"],
    [0, "nemokamai"],
    [0.00042, "iki 0,01 €"],
    [0.0312, "apie 0,04 €"],
  ])("%p shows as %s", (estimate, text) => {
    expect(describeRoundedPrice(estimate)).toBe(text);
  });
  test("a paid sum below one cent is not zero", () => {
    expect(describeSpent(0.001)).toBe("iki 0,01 €");
  });
  test("nothing spent has no minus sign", () => {
    expect(describeSpent(0)).toBe("0,00 €");
  });
});

test("a quality preset never moves free local work to a paid model", () => {
  expect(tierOfPreset("best", "glossary", "local")).toBe("local");
  expect(tierOfPreset("best", "suggestion", "cheap")).toBe("main");
  expect(tierOfPreset("fast", "analysis", "main")).toBe("cheap");
  expect(tierOfPreset("fast", "consistency", "main")).toBe("main");
});
