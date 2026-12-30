/** Answers in the shape of the Gemini API, and counts what the app sends to it. */
import { encode } from "gpt-tokenizer/encoding/o200k_base";
import type { BrowserContext, Route } from "playwright";
import { JOB_LIMITS } from "@/features/routing/job-limits";
import type { JobKind } from "@/shared/statuses";
import {
  CONTRADICTION,
  MODEL,
  PRECISE_DESCRIPTION,
  SIGNATURE,
  termOf,
  TOPICS,
  UNCAPPED_THOUGHTS,
} from "./token-scenario";

const API = "https://generativelanguage.googleapis.com/";
const CORS = { "access-control-allow-origin": "*", "access-control-allow-headers": "*" };

export interface GeminiCall {
  readonly kind: JobKind;
  readonly raw: string;
  readonly text: string;
  readonly input: number;
  readonly thoughts: number;
  readonly answer: number;
  readonly generationConfig: Record<string, unknown>;
}

interface GeminiRequest {
  readonly generationConfig?: Record<string, unknown>;
}

/** The recommended option holds the whole decision, so one press records it. */
const questionOf = ({ title, body, rule, edge, decision }: (typeof TOPICS)[number]) => ({
  title,
  body,
  options: [
    { label: rule, tradeOff: edge, decision },
    {
      label: "Sprendžia administratorius",
      tradeOff: "Lanksčiau, bet daugiau darbo",
      decision: edge,
    },
  ],
  recommended: rule,
  why: "Taisyklę lengva paaiškinti",
});

/** The first question in a batch, and the others one by one, as the interface asks for them. */
const createAnswers = (isContradictionOpen: () => boolean) => {
  let asked = 0;
  const nextTopic = () => ({ index: asked, topic: TOPICS[asked++] });
  return (kind: JobKind, text: string): object => {
    const { topic, index } = kind.startsWith("question")
      ? nextTopic()
      : { topic: undefined, index: 0 };
    switch (kind) {
      case "question-batch":
        return { questions: topic ? [questionOf(topic)] : [] };
      case "question-generation":
        return {
          question: topic ? questionOf(topic) : null,
          glossary: topic ? [termOf(index)] : [],
        };
      case "consistency": {
        // The answer names the contradiction only when the request holds both statements.
        const { statementA, statementB } = CONTRADICTION;
        const isVisible = text.includes(statementA) && text.includes(statementB);
        return {
          conflicts:
            isVisible && isContradictionOpen()
              ? [{ statementA, labelA: "Q10", statementB, labelB: "Q1" }]
              : [],
          affectedLabels: [],
        };
      }
      case "precise-description":
        return { description: PRECISE_DESCRIPTION };
      default:
        return {
          reply: "Idėja verta dėmesio. Patikslinkite taisykles.",
          proposedDescription: null,
        };
    }
  };
};

const MARKERS: ReadonlyArray<readonly [marker: string, kind: JobKind]> = [
  ["affectedLabels", "consistency"],
  ["precise and complete", "precise-description"],
  ["ONE most important", "question-generation"],
  ["up to six distinct", "question-batch"],
  ["proposedDescription", "idea-discussion"],
];

/** Every text that the provider reads and charges for, the answer schema included. */
const readTexts = (value: unknown): string[] => {
  if (typeof value !== "object" || value === null) return [];
  return Object.entries(value).flatMap(([key, child]) => {
    if (/^response(?:Json)?Schema$/.test(key)) return [JSON.stringify(child)];
    return key === "text" && typeof child === "string" ? [child] : readTexts(child);
  });
};

/** A model with a limit uses all of it here, so the measured saving is the smallest one. */
const simulateThoughts = (kind: JobKind, config: Record<string, unknown>): number =>
  "thinkingConfig" in config ? JOB_LIMITS[kind].thinking : UNCAPPED_THOUGHTS;

export const installFakeGemini = async (
  context: BrowserContext,
  isContradictionOpen: () => boolean,
): Promise<GeminiCall[]> => {
  const calls: GeminiCall[] = [];
  const answer = createAnswers(isContradictionOpen);

  const complete = async (route: Route): Promise<void> => {
    const raw = route.request().postData() ?? "{}";
    const body = JSON.parse(raw) as GeminiRequest;
    const text = readTexts(body).join("\n");
    const kind = MARKERS.find(([marker]) => text.includes(marker))?.[1];
    if (!kind) throw new Error(`Unknown request: ${text.slice(0, 200)}`);
    const reply = JSON.stringify(answer(kind, text));
    const generationConfig = body.generationConfig ?? {};
    const input = encode(text).length;
    const thoughts = simulateThoughts(kind, generationConfig);
    const visible = encode(reply).length;
    calls.push({ kind, raw, text, input, thoughts, answer: visible, generationConfig });
    // As in the logged call, the usage has no promptTokenCount.
    const payload = JSON.stringify({
      candidates: [
        {
          content: { role: "model", parts: [{ text: reply, thoughtSignature: SIGNATURE }] },
          finishReason: "STOP",
          index: 0,
        },
      ],
      usageMetadata: {
        candidatesTokenCount: visible,
        thoughtsTokenCount: thoughts,
        totalTokenCount: input + thoughts + visible,
      },
      modelVersion: MODEL,
    });
    const isStream = route.request().url().includes("streamGenerateContent");
    await route.fulfill({
      headers: { ...CORS, "content-type": isStream ? "text/event-stream" : "application/json" },
      body: isStream ? `data: ${payload}\n\n` : payload,
    });
  };

  await context.route(`${API}**`, async (route) => {
    const method = route.request().method();
    if (method === "OPTIONS") return route.fulfill({ status: 204, headers: CORS });
    if (method === "POST") return complete(route);
    return route.fulfill({
      headers: CORS,
      json: {
        models: [
          {
            name: `models/${MODEL}`,
            displayName: MODEL,
            supportedGenerationMethods: ["generateContent"],
          },
        ],
      },
    });
  });
  return calls;
};
