import { describe, expect, test } from "bun:test";
import type { Db } from "@/db/evolu";
import { jobHandlers } from "@/features/jobs/job-handlers";
import { createJobAsk } from "@/features/jobs/job-ai";
import { JOB_LIMITS } from "@/features/routing/job-limits";
import type { AiSetup } from "@/features/settings/setting-store";
import { hashBytes } from "@/lib/hash";
import { JOB_KINDS, type JobKind } from "@/shared/statuses";
import { decisionSetVersion } from "@/features/consistency/decision-set";
import {
  asId,
  buildIdea,
  buildJob,
  buildProposal,
  buildQuestion,
  buildTerm,
  NO_PRICING,
} from "./builders";
import { withFakeProvider } from "./fake-provider";
import { strictSchemaProblems } from "./strict-schema";

const MODEL = "gemini-4-neon";
const DEFINITION = "Savaitės treniruočių sąrašas su poilsio dienomis.";
const DECISION_END = "Išimtis galioja tik treneriui.";
const LONG_DECISION = `${"Planą keičia tik bėgikas, kai praleidžia treniruotę dėl ligos. ".repeat(8)}${DECISION_END}`;
/** The text of the confidence field, which stands once in every answer schema. */
const SCHEMA_MARK = "How sure you are";
/** These jobs apply or quote the terms and the decisions, so they get all of the text. */
const FULL_TEXT: ReadonlyArray<JobKind> = ["precise-description", "analysis", "technology"];
/** They compare decisions, so nothing else may reach them. */
const DECISIONS_ONLY: ReadonlyArray<JobKind> = ["pre-check", "consistency", "export-regeneration"];
/** They compare or collect from the decisions, and do not need the definitions. */
const FULL_DECISIONS: ReadonlyArray<JobKind> = [
  ...FULL_TEXT,
  ...DECISIONS_ONLY,
  "wording-drift",
  "glossary",
  "summary",
];

const IMAGE = new Uint8Array([1, 2, 3]);
const SHA256 = await hashBytes(IMAGE);
const created = { createdAt: "2026-01-01T10:00:00.000Z" };

const decided = buildQuestion({ decisionMarkdown: LONG_DECISION });
const rows: Record<string, object[]> = {
  idea: [buildIdea({ isTitleGenerated: 1 })],
  proposal: [
    buildProposal({
      kind: "precise",
      status: "accepted",
      decisionsKey: decisionSetVersion([decided]),
    }),
  ],
  question: [
    decided,
    buildQuestion({
      id: asId("question-2"),
      title: "Kiek kainuos?",
      status: "open",
      decisionMarkdown: null,
    }),
  ],
  glossaryTerm: [buildTerm({ definitionMarkdown: DEFINITION })],
  comment: [
    {
      ...created,
      id: "comment-1",
      questionId: "question-2",
      author: "user",
      bodyMarkdown: "Nemokamai.",
    },
  ],
  ideaComment: [
    { ...created, id: "comment-2", ideaId: "idea-1", author: "user", bodyMarkdown: "Ką manai?" },
  ],
  attachment: [
    {
      ...created,
      id: "image-1",
      ideaId: "idea-1",
      ownerKind: "description",
      attachedToId: "idea-1",
      fileName: "a.png",
      mimeType: "image/png",
      byteSize: IMAGE.length,
      sha256: SHA256,
    },
  ],
  attachmentChunk: [{ ...created, attachmentId: "any", index: 0, dataBase64: IMAGE.toBase64() }],
};

/** Reads the table name from the query. The handlers write only after an answer. */
const db = {
  loadQuery: async (query: string) => rows[/from \\?"(\w+)/.exec(query)?.[1] ?? ""] ?? [],
  update: () => undefined,
  insert: () => undefined,
} as unknown as Db;

/** The part of a page that makes an image smaller. */
const installCanvas = (): void => {
  class FakeImage {
    readonly naturalWidth = 10;
    readonly naturalHeight = 10;
    src = "";
    decode = async () => undefined;
  }
  const canvas = {
    getContext: () => null,
    toBlob: (done: (blob: Blob) => void) => done(new Blob([IMAGE], { type: "image/webp" })),
  };
  Object.assign(globalThis, { Image: FakeImage, document: { createElement: () => canvas } });
};

const inspect = async (kind: JobKind, structuredOutput = true) => {
  const job = buildJob({ jobKind: kind });
  const setup: AiSetup = {
    credential: { provider: "gemini", secret: "fake", baseUrl: null },
    model: MODEL,
    language: "lt",
    capabilities: { vision: true, webSearch: false, structuredOutput },
  };
  const ask = createJobAsk({
    jobId: job.id,
    ideaId: job.ideaId!,
    ideaTitle: "Example",
    owner: "test",
    secrets: [],
    kind,
    setup,
    signal: new AbortController().signal,
    pricing: NO_PRICING,
    onUsage: () => undefined,
    route: {
      provider: "gemini",
      models: { local: "", cheap: MODEL, main: MODEL },
      tier: "main",
      reasons: [],
      estimate: 0,
      language: "lt",
    },
  });
  const { posts } = await withFakeProvider([{ candidates: [] }], () =>
    jobHandlers[kind]({ db, setup, ask, kind, ideaId: job.ideaId!, targetId: "question-2" }),
  );
  return posts;
};

interface GeminiBody {
  readonly contents: readonly [{ readonly parts: ReadonlyArray<{ readonly text: string }> }];
  readonly systemInstruction: { readonly parts: ReadonlyArray<{ readonly text: string }> };
  readonly generationConfig: Record<string, unknown>;
}

describe("the raw request of each job kind", () => {
  test.each([...JOB_KINDS])("%s", async (kind) => {
    const { document: originalDocument, Image: originalImage } = globalThis;
    installCanvas();
    const posts = await inspect(kind);
    Object.assign(globalThis, { document: originalDocument, Image: originalImage });
    expect(posts).toHaveLength(1);
    const body = posts[0]!.body as unknown as GeminiBody;
    const raw = JSON.stringify(body);

    expect(raw.split(SCHEMA_MARK)).toHaveLength(2);
    expect(body.generationConfig).toMatchObject({
      responseMimeType: "application/json",
      responseJsonSchema: { type: "object" },
      thinkingConfig: { thinkingLevel: expect.stringMatching(/^(?:LOW|MEDIUM)$/) },
    });
    // OpenAI refuses the whole request when one field is optional.
    expect(strictSchemaProblems(body.generationConfig.responseJsonSchema)).toEqual([]);
    const { thinking, answer } = JOB_LIMITS[kind];
    expect(body.generationConfig.maxOutputTokens).toBeWithin(answer + thinking, answer + 8193);
    expect(raw).not.toMatch(/be concise|code fence|JSON Schema/i);
    expect(raw).not.toMatch(/thoughtSignature/i);
    expect(raw.includes(DEFINITION)).toBe(FULL_TEXT.includes(kind));
    expect(raw.includes(DECISION_END)).toBe(FULL_DECISIONS.includes(kind));
    if (!DECISIONS_ONLY.includes(kind)) return;
    const [{ parts }] = body.contents;
    expect(parts.map(({ text }) => text).join("")).toBe(`[Q1] ${LONG_DECISION}`);
  });
});

test("a model without structured output gets the schema once, as text", async () => {
  const [post] = await inspect("question-generation", false);
  const body = post!.body as unknown as GeminiBody;
  expect(body.generationConfig).not.toHaveProperty("responseJsonSchema");
  expect(JSON.stringify(body).split(SCHEMA_MARK)).toHaveLength(2);
  expect(body.systemInstruction.parts[0]!.text).toContain("matches this JSON Schema");
});
