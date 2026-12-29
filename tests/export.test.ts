import { describe, expect, test } from "bun:test";
import {
  appendWarnings,
  buildExport,
  describeWarning,
  findExportWarnings,
  uniqueFileNames,
} from "@/features/export/build-export";
import { cleanMetaText, findContextPhrases } from "@/features/export/meta-text";
import { buildConflict, buildIdea, buildTerm } from "./builders";

const input = {
  idea: buildIdea(),
  questions: [],
  glossary: [buildTerm()],
  images: [{ fileName: "ekranas.png" }],
};

describe("buildExport", () => {
  test("holds the title, description, images and glossary, and nothing else", () => {
    expect(buildExport(input)).toBe(
      "# Bėgimo treneris\n\nProgramėlė sudaro bėgimo planą.\n\n## Nuorodiniai vaizdai\n\n- ekranas.png\n\n## Žodynas\n\n- **Planas** – Savaitės treniruočių sąrašas.\n",
    );
  });

  test("leaves out empty sections", () => {
    expect(buildExport({ ...input, glossary: [], images: [] })).toBe(
      "# Bėgimo treneris\n\nProgramėlė sudaro bėgimo planą.\n",
    );
  });

  test("uses the accepted text while it is fresh", () => {
    const idea = buildIdea({ acceptedPromptMarkdown: "Pataisytas tekstas." });
    expect(buildExport({ ...input, idea })).toContain("Pataisytas tekstas.");
  });

  test("never leaks a stale accepted text", () => {
    const idea = buildIdea({
      acceptedPromptMarkdown: "PASENĘS tekstas.",
      acceptedPromptStale: 1,
    });
    const markdown = buildExport({ ...input, idea });
    expect(markdown).not.toContain("PASENĘS");
    expect(markdown).toContain("Programėlė sudaro bėgimo planą.");
  });

  test("keeps the title on one line", () => {
    const idea = buildIdea({ title: "Bėgimo\n# treneris" });
    expect(buildExport({ ...input, idea })).toStartWith("# Bėgimo # treneris\n");
  });

  test("lists images with equal names once each", () => {
    expect(uniqueFileNames(["a.png", "a.png", "a.png", "b"])).toEqual([
      "a.png",
      "a-2.png",
      "a-3.png",
      "b",
    ]);
  });
});

describe("cleanMetaText", () => {
  test("removes a question and answer section with its subsections", () => {
    const markdown =
      "Pradžia.\n\n## Klausimai ir atsakymai\n\n### Kas?\n\nVisi.\n\n## Kaina\n\nNemokama.";
    expect(cleanMetaText(markdown)).toBe("Pradžia.\n\n## Kaina\n\nNemokama.");
  });

  test.each([
    "Paklauskite vartotojo, kuris teiginys teisingas.",
    "Ask the user which statement wins.",
    "Failai turi būti iki 400 eilučių.",
    "Laikykis Clean Code principų.",
    "Tu esi patyręs programuotojas.",
  ])("removes the instruction: %s", (line) => {
    expect(cleanMetaText(`Produktas.\n${line}\nPabaiga.`)).toBe("Produktas.\nPabaiga.");
  });

  test.each(["## Dažni klausimai\n\nPagalba.", "Naudotojas klausia trenerio patarimo."])(
    "keeps product text: %s",
    (markdown) => {
      expect(cleanMetaText(markdown)).toBe(markdown);
    },
  );

  test("does not change code blocks", () => {
    const markdown = "```\n# Klausimai ir atsakymai\n```";
    expect(cleanMetaText(markdown)).toBe(markdown);
  });
});

describe("warnings", () => {
  const ready = {
    idea: buildIdea(),
    markdown: "Tekstas",
    conflicts: [],
    openQuestions: 0,
    isPreciseConfirmed: true,
    isTechnologyChosen: true,
    consistency: "fresh",
  } as const;

  test("there are none when everything is finished", () => {
    expect(findExportWarnings(ready)).toEqual([]);
  });

  test("tell that the description is not confirmed and questions are open", () => {
    const warnings = findExportWarnings({ ...ready, isPreciseConfirmed: false, openQuestions: 2 });
    expect(warnings.map(describeWarning)).toEqual([
      "Tikslus aprašymas dar nepatvirtintas",
      "Yra neišspręstų klausimų: 2",
    ]);
  });

  test("tell once that no technology is chosen", () => {
    const warnings = findExportWarnings({ ...ready, isTechnologyChosen: false });
    expect(warnings.map(describeWarning)).toEqual(["Technologijos nepasirinktos"]);
  });

  test("a fresh accepted text needs no confirmed description", () => {
    const idea = buildIdea({ acceptedPromptMarkdown: "Pataisytas tekstas." });
    expect(findExportWarnings({ ...ready, idea, isPreciseConfirmed: false })).toEqual([]);
  });

  test.each(["unchecked", "outdated"] as const)("tell that conflicts are %s", (consistency) => {
    expect(findExportWarnings({ ...ready, consistency })).toEqual([
      { kind: "unchecked-conflicts", state: consistency },
    ]);
  });

  test("finds wording that depends on the discussion", () => {
    expect(findContextPhrases("Naudojame variantą A, kaip aptarta aukščiau.")).toEqual([
      "variantą A",
      "kaip aptarta aukščiau",
    ]);
  });

  test("does not flag ordinary text", () => {
    expect(findContextPhrases("Yra trys variantai: a, b ir c. Kaina matoma.")).toEqual([]);
  });

  test("reports open conflicts and a stale text, but not dismissed conflicts", () => {
    const idea = buildIdea({
      acceptedPromptMarkdown: "x",
      acceptedPromptStale: 1,
    });
    const warnings = findExportWarnings({
      ...ready,
      idea,
      conflicts: [buildConflict(), buildConflict({ status: "dismissed" })],
    });
    expect(warnings.map(({ kind }) => kind)).toEqual(["stale-prompt", "conflict"]);
  });

  test("adds warnings to the file only when there are some", () => {
    expect(appendWarnings("tekstas\n", [])).toBe("tekstas\n");
    expect(appendWarnings("tekstas\n", [{ kind: "stale-prompt" }])).toContain("## Įspėjimai");
  });
});
