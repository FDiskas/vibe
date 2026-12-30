import { describe, expect, test } from "bun:test";
import type { AnalysisReport, Idea, Question, TechnologyItem } from "@/db/rows";
import { analyzeIdea, cleanCorrection } from "@/features/analysis/analysis-job";
import { describeBlockers } from "@/features/analysis/analysis-context";
import { buildExport } from "@/features/export/build-export";
import type { JobContext } from "@/features/jobs/job-runner";
import { preparePreciseDescription } from "@/features/proposals/precise-description-job";
import { decideQuestion } from "@/features/questions/question-store";
import {
  cleanTechnology,
  type NamedTechnology,
  type RecommendedTechnology,
  type TechnologyAnswer,
} from "@/features/technology/technology-answer";
import {
  isTechnologyChosen,
  listTechnologyDecisions,
  withoutTechnologySection,
  withTechnologySection,
} from "@/features/technology/technology-decisions";
import {
  FIRST_PICK,
  NOT_NEEDED,
  OWN_CHOICE,
  selectionOf,
} from "@/features/technology/technology-pick";
import { choicesOf } from "@/features/questions/question-options";
import { sortByArea } from "@/features/technology/item-state";
import { recommendTechnology } from "@/features/technology/technology-job";
import { acceptItems, rejectItems } from "@/features/technology/technology-store";
import { asId, buildIdea, buildProposal, buildQuestion, buildTechnologyItem } from "./builders";
import { createMemoryDb } from "./memory-db";

const DESCRIPTION = "Programėlė sudaro bėgimo planą.";

const recommend = (changes: Partial<RecommendedTechnology> = {}): RecommendedTechnology => ({
  area: "stack",
  choice: "React 19",
  alternatives: [{ name: "Svelte 5", tradeOff: "Mažiau kodo, bet mažesnė ekosistema." }],
  tradeOff: "Didelė ekosistema, bet daugiau kodo.",
  sources: ["https://react.dev/versions"],
  ...changes,
});
const name = (changes: Partial<NamedTechnology> = {}): NamedTechnology => ({
  area: "storage-sync",
  name: "Supabase",
  finding: "Tinka, nemokamas planas turi ribas.",
  isBlocker: false,
  replacement: null,
  sources: [],
  ...changes,
});
const HOSTING = recommend({
  area: "hosting",
  choice: "Fly.io",
  alternatives: [{ name: "Hetzner", tradeOff: "Pigiau, bet daugiau priežiūros." }],
});
const BLOCKED = name({
  isBlocker: true,
  finding: "Neveikia be tinklo, o programėlė turi veikti.",
  replacement: "Evolu 8",
});

const openIdea = (idea: Partial<Idea> = {}, rows: Record<string, object[]> = {}) => {
  const store = createMemoryDb({
    idea: [buildIdea({ status: "ready", descriptionMarkdown: DESCRIPTION, ...idea })],
    ...rows,
  });
  const read = {
    idea: () => store.read<Idea>("idea")[0]!,
    questions: () => store.read<Question>("question"),
    items: () => store.read<TechnologyItem>("technologyItem"),
    pending: () =>
      store.read<TechnologyItem>("technologyItem").filter(({ status }) => status === "pending"),
    reports: () => store.read<AnalysisReport>("analysisReport"),
    exported: () =>
      buildExport({ idea: read.idea(), questions: read.questions(), glossary: [], images: [] }),
  };
  return { db: store.db, read, store };
};
type OpenIdea = ReturnType<typeof openIdea>;

/** Runs a job handler with one scripted answer, and returns the context that it sent. */
const runJob = async (
  handler: typeof analyzeIdea,
  { db }: OpenIdea,
  answer: object,
): Promise<string> => {
  let sent = "";
  await handler({
    db,
    ideaId: asId("idea-1"),
    targetId: null,
    kind: "analysis",
    setup: { capabilities: { webSearch: true } },
    ask: async (task: { context: string; clean?: (value: object) => { value: object } }) => {
      sent = task.context;
      return task.clean?.(answer).value ?? answer;
    },
  } as unknown as JobContext);
  return sent;
};

const analyze = (idea: OpenIdea, technology: Partial<TechnologyAnswer>, changes: object = {}) =>
  runJob(analyzeIdea, idea, {
    report: "Įgyvendinti galima.",
    blockers: [],
    missingFromDescription: [],
    correctedDescription: null,
    technology: { named: [], recommendation: [], ...technology },
    ...changes,
  });

describe("an idea that names its technologies", () => {
  test("gets a check and no replacement", async () => {
    const idea = openIdea({ descriptionMarkdown: "Duomenys saugomi Supabase." });
    const replacement = recommend({ area: "storage-sync", choice: "Firebase" });
    await analyze(idea, { named: [name()], recommendation: [replacement, HOSTING] });
    expect(idea.read.reports()[0]!.technologyMarkdown).toContain("**Supabase**");
    expect(idea.read.items().map(({ choice }) => choice)).toEqual(["Fly.io"]);
    expect(idea.read.idea().status).toBe("ready");
  });

  test("suggests a question for each blocker and stays where it is", async () => {
    const idea = openIdea();
    const second = name({ name: "Heroku", area: "hosting", isBlocker: true });
    await analyze(idea, { named: [BLOCKED, second] });
    expect(idea.read.idea().status).toBe("ready");
    expect(idea.read.questions()).toMatchObject([
      {
        title: "Kuo pakeisti „Supabase“?",
        status: "suggested",
        technologyArea: "storage-sync",
        suggestedDecisionMarkdown: "Evolu 8",
        bodyMarkdown: BLOCKED.finding,
      },
      { title: "Kuo pakeisti „Heroku“?", status: "suggested" },
    ]);
    expect(idea.read.items()).toEqual([]);
    expect(describeBlockers(idea.read.reports()[0])).toContain("Heroku");
  });

  test("does not suggest the same question after another analysis", async () => {
    const idea = openIdea();
    for (let run = 0; run < 3; run += 1) await analyze(idea, { named: [BLOCKED] });
    expect(idea.read.questions()).toHaveLength(1);
  });
});

test("a product blocker becomes a suggested question", async () => {
  const idea = openIdea();
  await analyze(idea, {}, { blockers: ["Reikia licencijos."] });
  expect(idea.read.idea().status).toBe("ready");
  expect(idea.read.questions()).toMatchObject([
    { title: "Kaip išspręsti kliūtį: Reikia licencijos.", status: "suggested" },
  ]);
});

describe("an idea without technologies", () => {
  test("gets items that change nothing until the user accepts them", async () => {
    const idea = openIdea();
    const before = idea.read.exported();
    await analyze(idea, { recommendation: [recommend(), HOSTING] });
    expect(idea.read.items()).toMatchObject([
      {
        choice: "React 19",
        alternativesMarkdown: "- Svelte 5",
        reason: recommend().tradeOff,
        sourcesMarkdown: "- https://react.dev/versions",
      },
      { choice: "Fly.io" },
    ]);
    expect([idea.read.questions(), idea.read.exported()]).toEqual([[], before]);
  });

  test("keeps an accepted item as a decision with its reason, also after a double click", async () => {
    const idea = openIdea();
    await analyze(idea, { recommendation: [recommend(), HOSTING] });
    const [stack] = idea.read.items();
    const selection = selectionOf(stack!, FIRST_PICK)!;
    acceptItems(idea.db, [selection], idea.read.questions());
    acceptItems(idea.db, [selection], idea.read.questions());
    expect(idea.read.questions()).toMatchObject([
      {
        status: "resolved",
        decisionMarkdown: "React 19",
        decisionSource: "ai-suggested",
        isRecommendationAccepted: 1,
        technologyArea: "stack",
        adrReason: recommend().tradeOff,
      },
    ]);
    const exported = idea.read.exported();
    expect(exported).toContain(
      "## Pasirinktos technologijos\n\n- **Technologijų pagrindas** – React 19\n",
    );
    expect(exported).not.toContain("Fly.io");
  });

  test("keeps an alternative with its own trade-off, and its cards for a later change", async () => {
    const idea = openIdea();
    await analyze(idea, { recommendation: [recommend()] });
    const [item] = idea.read.items();
    acceptItems(idea.db, [selectionOf(item!, { id: "Svelte 5", text: "" })!], []);
    const [question] = idea.read.questions();
    expect(question).toMatchObject({
      decisionMarkdown: "Svelte 5",
      adrReason: "Mažiau kodo, bet mažesnė ekosistema.",
      decisionSource: "ai-suggested",
      isRecommendationAccepted: 0,
    });
    expect(choicesOf(question!).options.map(({ label }) => label)).toEqual([
      "React 19",
      "Svelte 5",
    ]);
  });

  test("keeps the words of the user", () => {
    const idea = openIdea({}, { technologyItem: [buildTechnologyItem()] });
    const [item] = idea.read.items();
    acceptItems(idea.db, [selectionOf(item!, { id: OWN_CHOICE, text: " Vue 3 " })!], []);
    expect(idea.read.questions()).toMatchObject([
      { decisionMarkdown: "Vue 3", decisionSource: "manual", isRecommendationAccepted: 0 },
    ]);
  });

  test("takes no choice for a part that the product does not need", () => {
    expect(selectionOf(buildTechnologyItem(), { id: NOT_NEEDED, text: "" })).toBeNull();
  });

  test("changes no decision and no export when everything is rejected", async () => {
    const idea = openIdea({}, { question: [buildQuestion()] });
    const before = [idea.read.questions(), idea.read.exported()];
    await analyze(idea, { recommendation: [recommend(), HOSTING] });
    rejectItems(idea.db, idea.read.items());
    expect([idea.read.questions(), idea.read.exported()]).toEqual(before);
    expect(idea.read.idea().status).toBe("ready");
  });
});

describe("another variant", () => {
  const items = [
    buildTechnologyItem(),
    buildTechnologyItem({ id: asId("technology-2"), area: "hosting", choice: "Fly.io" }),
    buildTechnologyItem({
      id: asId("technology-3"),
      area: "runtime",
      choice: "Deno",
      status: "rejected",
    }),
  ];

  test("replaces only the waiting items of its areas and knows the earlier ones", async () => {
    const idea = openIdea({}, { technologyItem: items });
    const sent = await runJob(recommendTechnology, idea, {
      named: [],
      recommendation: [
        recommend({ choice: "SolidJS" }),
        recommend({ area: "runtime", choice: "deno" }),
      ],
    });
    expect(idea.read.pending().map(({ choice }) => choice)).toEqual(["Fly.io", "SolidJS"]);
    expect(sent).toContain("# Rejected technologies\n\n- Vykdymo aplinka: Deno");
    expect(sent).toContain("# Already proposed\n\n- Technologijų pagrindas: React 19");
  });

  test("does not touch an accepted area, but adds another library", async () => {
    const idea = openIdea(
      {},
      {
        question: [
          buildQuestion({ technologyArea: "stack", decisionMarkdown: "React 19" }),
          buildQuestion({ id: asId("q2"), technologyArea: "libraries", decisionMarkdown: "Zod 4" }),
        ],
      },
    );
    const library = recommend({ area: "libraries", choice: "TanStack Query" });
    await runJob(recommendTechnology, idea, {
      named: [name({ area: "libraries", name: "Zod" })],
      recommendation: [recommend({ choice: "Svelte 5" }), library],
    });
    expect(idea.read.pending().map(({ choice }) => choice)).toEqual(["TanStack Query"]);
  });
});

test("the list of technologies shows the decision that the question holds now", async () => {
  const idea = openIdea({}, { technologyItem: [buildTechnologyItem()] });
  acceptItems(idea.db, [selectionOf(idea.read.items()[0]!, FIRST_PICK)!], []);
  const [question] = idea.read.questions();
  await decideQuestion(idea.db, question!, { markdown: "Svelte 5", source: "manual" });
  expect(listTechnologyDecisions(idea.read.questions())).toContain("Svelte 5");
});

test("items stand in the order of the areas", () => {
  const hosting = buildTechnologyItem({ id: asId("a"), area: "hosting", position: "a0" });
  const stack = buildTechnologyItem({ id: asId("b"), area: "stack", position: "a1" });
  expect(sortByArea([hosting, stack]).map(({ area }) => area)).toEqual(["stack", "hosting"]);
});

describe("cleanTechnology", () => {
  const state = { questions: [], items: [], hasWebSearch: true };
  test.each([
    ["no alternative", recommend({ alternatives: [{ name: " ", tradeOff: "" }] })],
    ["no trade-off", recommend({ tradeOff: "" })],
    ["no choice", recommend({ choice: " " })],
  ])("drops an item with %s and says so", (_, item) => {
    const { value, dropped } = cleanTechnology({ named: [], recommendation: [item] }, state);
    expect([value.recommendation.length, dropped.length]).toEqual([0, 1]);
  });
  test("keeps at most two alternatives", () => {
    const item = recommend({
      alternatives: ["A", "B", "C"].map((each) => ({ name: each, tradeOff: "X" })),
    });
    const { value } = cleanTechnology({ named: [], recommendation: [item] }, state);
    expect(value.recommendation[0]!.alternatives.map((each) => each.name)).toEqual(["A", "B"]);
  });
  test("keeps no link without a web search", () => {
    const answer = { named: [name({ sources: ["https://a.lt"] })], recommendation: [HOSTING] };
    const { value } = cleanTechnology(answer, { ...state, hasWebSearch: false });
    expect([...value.named, ...value.recommendation].flatMap(({ sources }) => sources)).toEqual([]);
  });
});

test("a correction with a proposed technology is dropped, and one without it stays", () => {
  expect(cleanCorrection("Kuriama su React 19.", DESCRIPTION, [recommend()]).value).toBeNull();
  expect(cleanCorrection("Kuriama aiškiai.", DESCRIPTION, [recommend()]).value).not.toBeNull();
  expect(cleanCorrection("Su React 19.", "Reikia React 19.", [recommend()]).dropped).toEqual([]);
});

describe("the technology section of a text", () => {
  const decision = buildQuestion({ technologyArea: "stack", decisionMarkdown: "React 19" });
  const withSection = withTechnologySection("Tekstas.\n\n## Kaina\n\nNemokama.", [decision]);

  test("follows a changed decision without a second copy", () => {
    const changed = withTechnologySection(withSection, [
      { ...decision, decisionMarkdown: "Vue 3" },
    ]);
    expect(changed).toEndWith(
      "Nemokama.\n\n## Pasirinktos technologijos\n\n- **Technologijų pagrindas** – Vue 3",
    );
    expect(changed).not.toContain("React");
  });
  test("goes away with the last decision, and the next section stays", () => {
    expect(withTechnologySection(`${withSection}\n\n## Pabaiga\n\nX`, [])).toBe(
      "Tekstas.\n\n## Kaina\n\nNemokama.\n\n## Pabaiga\n\nX",
    );
  });
  test("never touches a text or a code block of the user", () => {
    const own = "## Technologijos\n\nReact\n\n```\n## Pasirinktos technologijos\n```\n";
    expect(withoutTechnologySection(own)).toBe(own);
  });
});

test("the precise description holds exactly the accepted technologies", async () => {
  const accepted = buildQuestion({ technologyArea: "stack", decisionMarkdown: "React 19" });
  const idea = openIdea(
    {},
    { question: [accepted], technologyItem: [buildTechnologyItem({ choice: "Fly.io" })] },
  );
  const sent = await runJob(preparePreciseDescription, idea, { description: "Tikslus tekstas." });
  const [proposal] = idea.store.read<ReturnType<typeof buildProposal>>("proposal");
  expect(proposal!.bodyMarkdown).toBe(
    "Tikslus tekstas.\n\n## Pasirinktos technologijos\n\n- **Technologijų pagrindas** – React 19",
  );
  expect(sent).toContain("## Technology decisions");
  expect(sent).not.toContain("Fly.io");
});

test("a technology decision keeps the corrected text, and a product decision does not", async () => {
  const corrected = { acceptedPromptMarkdown: "Pataisyta.", acceptedPromptStale: 0 as const };
  const technology = buildQuestion({ technologyArea: "stack" });
  const idea = openIdea(corrected, { question: [technology] });
  await decideQuestion(idea.db, technology, { markdown: "Vue 3", source: "manual" });
  expect(idea.read.exported()).toContain("Pataisyta.\n\n## Pasirinktos technologijos");
  await decideQuestion(idea.db, buildQuestion(), { markdown: "Kitaip", source: "manual" });
  expect(idea.read.exported()).not.toContain("Pataisyta.");
});

describe("isTechnologyChosen", () => {
  const idea = buildIdea({ descriptionMarkdown: "Kuriama su Supabase'u." });
  const base = { idea, questions: [], reports: [] };
  test.each([
    ["nothing was analysed", base, false],
    [
      "an old report has no technologies",
      { ...base, reports: [{ namedTechnologies: null }] },
      false,
    ],
    ["the idea names none", { ...base, reports: [{ namedTechnologies: "" }] }, false],
    ["the idea names one", { ...base, reports: [{ namedTechnologies: "Supabase" }] }, true],
    ["the named one is gone", { ...base, reports: [{ namedTechnologies: "Heroku" }] }, false],
    [
      "a decision exists",
      { ...base, questions: [buildQuestion({ technologyArea: "stack" })] },
      true,
    ],
    ["only a product decision exists", { ...base, questions: [buildQuestion()] }, false],
  ])("%s", (_, input, expected) => {
    expect(isTechnologyChosen(input)).toBe(expected);
  });
});
