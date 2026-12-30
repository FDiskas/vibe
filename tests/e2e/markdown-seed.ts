/** A backup with Markdown in every text that a person or Amber can write, for each step of the path. */
import { createHash } from "node:crypto";
import type { Idea, Question } from "@/db/rows";
import type { Backup } from "@/features/backup/backup";
import { decisionSetVersion, productSetVersion } from "@/features/consistency/decision-set";
import { descriptionKeyOf } from "@/features/wording-drift/latest-drift";
import {
  buildConflict,
  buildIdea,
  buildItem,
  buildJob,
  buildProposal,
  buildQuestion,
  buildTechnologyItem,
  buildTerm,
} from "../builders";

const ID_BYTES = 16;
export const LINK = "https://example.com/kaina";
/** What a hostile text could try. Nothing of it may run or stay clickable. */
const HOSTILE = [
  "<script>window.hacked = 1</script>",
  '<img src="x" onerror="window.hacked = 1">',
  '<b onclick="window.hacked = 1">paspausk</b>',
  "[spąstai](javascript:window.hacked=1)",
  '<a href="javascript:window.hacked=1">spąstai</a>',
];

/** A real id, equal in each run. The branded types of the tables take it without a cast. */
export const idOf = <Id>(name: string): Id =>
  createHash("sha256")
    .update(name)
    .digest()
    .subarray(0, ID_BYTES)
    .toString("base64url") as unknown as Id;

/** The word must show up in bold on the surface with this name. */
const bold = (surface: string): string => `**ryšk-${surface}**`;
const text = (surface: string): string =>
  `Tekstas ${bold(surface)} su _kursyvu_, __pabraukimu__ ir \`kodu\``;
const document = (surface: string): string =>
  `## Antraštė ${bold(`${surface}-h`)}\n\n${text(surface)}.\n\n- punktas ${bold(`${surface}-li`)}\n\n${HOSTILE.join("\n\n")}`;

export const TITLES = {
  conflict: "Ginčas dėl teisių",
  question: "Klausimas apie kainą",
  analysis: "Analizės laukianti",
  description: "Aprašymo laukianti",
  export: "Eksporto laukianti",
  build: "Kuriama programa",
  done: "Baigta programa",
  archive: "Archyvo programa",
} as const;
export type IdeaName = keyof typeof TITLES;

const ideaOf = (name: IdeaName, changes: Partial<Idea> = {}): Idea =>
  buildIdea({
    id: idOf(name),
    title: `${TITLES[name]} ${bold(`${name}-title`)}`,
    descriptionMarkdown: document(`${name}-description`),
    ...changes,
  });

const questionOf = (idea: IdeaName, name: string, changes: Partial<Question> = {}): Question =>
  buildQuestion({
    id: idOf(`${idea}-${name}`),
    ideaId: idOf(idea),
    title: `Klausimas ${bold(`${name}-title`)}?`,
    bodyMarkdown: document(`${name}-body`),
    decisionMarkdown: `Sprendimas ${text(`${name}-decision`)}.`,
    adrReason: text(`${name}-reason`),
    ...changes,
  });

const OPTIONS = {
  options: [
    {
      label: text("option-a"),
      tradeOff: `Žr. [kainas](${LINK}). ${bold("tradeoff-a")}`,
      decision: "A",
    },
    {
      label: `## Didelis ${bold("option-b")}\n\n- pirmas\n- antras\n\n|a|b|\n|-|-|\n|1|2|`,
      tradeOff: `${"Ilgas paaiškinimas ".repeat(8)}${bold("tradeoff-b")}`,
      decision: "B",
    },
  ],
  recommended: text("option-a"),
  why: text("option-why"),
};

const exportQuestions = [questionOf("export", "export-q")];
const exportIdea = ideaOf("export");
const analysisQuestions = [questionOf("analysis", "analysis-q")];
const buildQuestions = [questionOf("build", "build-q")];
const confirmed = (idea: IdeaName, questions: ReadonlyArray<Question>) =>
  buildProposal({
    id: idOf(`${idea}-confirmed`),
    ideaId: idOf(idea),
    kind: "precise",
    status: "accepted",
    decisionsKey: productSetVersion(questions),
  });
const conflictSource = (name: string) => `question:${idOf<string>(`conflict-${name}`)}`;
const sides = { sourceA: conflictSource("left"), sourceB: conflictSource("right") };
const report = (idea: IdeaName, changes: object = {}) => ({
  id: idOf(`${idea}-report`),
  createdAt: "2026-01-02T10:00:00.000Z",
  ideaId: idOf(idea),
  reportMarkdown: `## Trumpa ${bold("finding-title")}\n\n${text("finding")}\n\n## Ilga\n\n${"Ilgas sakinys apie riziką. ".repeat(12)}\n\n${document("finding-long")}`,
  blockersMarkdown: text("blocker"),
  webSearchEnabled: 0,
  reviewedAt: null,
  ...changes,
});

const tables = {
  idea: [
    ideaOf("conflict"),
    ideaOf("question", { status: "questions" }),
    ideaOf("analysis"),
    ideaOf("description"),
    exportIdea,
    ideaOf("build", { isImplementing: 1, implementationUrl: "https://example.com/" }),
    ideaOf("done", { status: "done" }),
    ideaOf("archive", { isArchived: 1 }),
  ],
  question: [
    questionOf("conflict", "left"),
    questionOf("conflict", "right", { position: "a1" }),
    questionOf("conflict", "cancelled", { status: "cancelled", position: "a2" }),
    questionOf("conflict", "other", {
      title: "Kokia **sprendimų būsena**?",
      decisionMarkdown: `Rašo nariai ir svečiai kiekvieną dieną ${bold("other-decision")}.`,
      position: "a3",
    }),
    questionOf("question", "asked", {
      status: "open",
      decisionMarkdown: null,
      resolvedAt: null,
      optionsJson: JSON.stringify(OPTIONS),
    }),
    ...analysisQuestions,
    questionOf("analysis", "suggested", { status: "suggested", decisionMarkdown: null }),
    questionOf("description", "description-q"),
    ...exportQuestions,
    ...buildQuestions,
  ],
  comment: [
    {
      id: idOf("comment-history"),
      createdAt: "2026-01-01T10:00:00.000Z",
      questionId: idOf("conflict-left"),
      author: "ai",
      bodyMarkdown: document("history-comment"),
    },
    {
      id: idOf("comment-question"),
      createdAt: "2026-01-01T10:00:00.000Z",
      questionId: idOf("question-asked"),
      author: "ai",
      bodyMarkdown: document("question-comment"),
    },
  ],
  ideaComment: ["ai", "user"].map((author) => ({
    id: idOf(`idea-comment-${author}`),
    createdAt: "2026-01-01T10:00:00.000Z",
    ideaId: idOf("conflict"),
    author,
    bodyMarkdown: document(`discussion-${author}`),
  })),
  glossaryTerm: (["conflict", "export"] as const).map((idea) =>
    buildTerm({
      id: idOf(`${idea}-term`),
      ideaId: idOf(idea),
      term: `Narys ${bold("term")}`,
      definitionMarkdown: text("definition"),
    }),
  ),
  conflict: [
    buildConflict({
      ...sides,
      id: idOf("conflict-open"),
      ideaId: idOf("conflict"),
      statementA: `${bold("statement-a")} gali tik skaityti, žr. [kainas](${LINK}).\nAntra eilutė su \`a**b\`.`,
      // One sentence out of a bold passage brings only one half of the marks with it.
      statementB: `**Kiekvienas svečias gali rašyti. Taip pat ${bold("statement-b")} ir \`kodas\`. ${HOSTILE.join(" ")}`,
      topic: `Kas gali ${bold("topic")}`,
      recommendedSide: "A",
      recommendedReason: text("recommendation"),
    }),
    buildConflict({
      ...sides,
      id: idOf("conflict-uncertain"),
      ideaId: idOf("conflict"),
      statementA: text("uncertain-a"),
      statementB: text("uncertain-b"),
      isUncertain: 1,
    }),
    buildConflict({
      ...sides,
      id: idOf("conflict-settled"),
      ideaId: idOf("conflict"),
      statementA: text("settled-a"),
      statementB: text("settled-b"),
      status: "dismissed",
    }),
  ],
  verificationItem: (["build", "done"] as const).map((idea) =>
    buildItem({
      id: idOf(`${idea}-item`),
      ideaId: idOf(idea),
      title: `Mygtukas ${bold(`${idea}-item-title`)}`,
      detailMarkdown: document("item-detail"),
      fixPromptMarkdown: document("item-fix"),
    }),
  ),
  proposal: [
    confirmed("analysis", analysisQuestions),
    confirmed("export", exportQuestions),
    confirmed("build", buildQuestions),
    confirmed("description", []),
    buildProposal({
      id: idOf("description-pending"),
      ideaId: idOf("description"),
      kind: "precise",
      bodyMarkdown: `${document("description-description")}\n\nNauja pastraipa ${bold("precise")}.`,
    }),
    buildProposal({
      id: idOf("discussion-proposal"),
      ideaId: idOf("conflict"),
      bodyMarkdown: document("proposal"),
    }),
  ],
  analysisReport: [
    report("analysis"),
    report("export", { reviewedAt: "2026-01-03T10:00:00.000Z" }),
    report("build", { reviewedAt: "2026-01-03T10:00:00.000Z" }),
  ],
  technologyItem: [
    buildTechnologyItem({
      id: idOf("technology"),
      ideaId: idOf("analysis"),
      choice: `React ${bold("technology")}`,
      reason: text("technology-reason"),
      alternativesJson: JSON.stringify([
        { name: `Svelte ${bold("alternative")}`, tradeOff: text("alternative-tradeoff") },
      ]),
      sourcesMarkdown: `- [React](${LINK}) ${bold("sources")}`,
    }),
  ],
  jobLog: [
    buildJob({
      id: idOf("drift"),
      ideaId: idOf("export"),
      jobKind: "wording-drift",
      status: "done",
      resultJson: JSON.stringify({
        check: "wording-drift",
        version: decisionSetVersion(exportQuestions),
        descriptionKey: descriptionKeyOf(exportIdea),
        differences: [
          {
            decision: text("drift-decision"),
            description: text("drift-description"),
            note: text("drift-note"),
          },
        ],
      }),
    }),
  ],
};

export const seed = {
  format: "vibe-idejos-backup",
  version: 1,
  exportedAt: "2026-01-04T10:00:00.000Z",
  tables,
} as unknown as Backup;
