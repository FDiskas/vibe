import { expect, test } from "bun:test";
import type { ModelListing } from "@/features/ai/ai-request";
import { suitableModels } from "@/features/ai/providers/suitable-models";
import type { ProviderId } from "@/shared/providers";

const model = (id: string, label = id, changes = {}): ModelListing => ({
  id,
  label,
  capabilities: { webSearch: true, structuredOutput: true, vision: true, ...changes },
});
const idsOf = (provider: ProviderId, models: ReadonlyArray<ModelListing>): string[] =>
  suitableModels(provider, models).map(({ id }) => id);

test("media models are left out", () => {
  const ids = [
    "gpt-6.3-astra",
    "gpt-image-1",
    "gpt-4o-mini-tts",
    "gpt-realtime",
    "gpt-4o-transcribe",
    "gpt-audio",
    "gpt-4o-search-preview",
    "gpt-3.5-turbo-instruct",
  ];
  expect(
    idsOf(
      "openai",
      ids.map((id) => model(id)),
    ),
  ).toEqual(["gpt-6.3-astra"]);
});

test("only Gemini text models stay", () => {
  const ids = [
    "gemini-3.8-flash",
    "gemini-2.5-flash-image",
    "gemini-live-2.5-flash",
    "gemini-robotics-er-1.5",
    "gemini-embedding-001",
    "gemma-3-27b-it",
    "imagen-4",
  ];
  expect(
    idsOf(
      "gemini",
      ids.map((id) => model(id)),
    ),
  ).toEqual(["gemini-3.8-flash"]);
});

test("a model without exact formats or vision is left out", () => {
  const models = [
    model("a/full"),
    model("a/blind", "Blind", { vision: false }),
    model("a/loose", "Loose", { structuredOutput: false }),
  ];
  expect(idsOf("openrouter", models)).toEqual(["a/full"]);
});

test("a custom service keeps models with unknown abilities", () => {
  const unknown = { webSearch: false, structuredOutput: false, vision: false };
  const models = [model("llama-3-8b-instruct", undefined, unknown), model("whisper-1")];
  expect(idsOf("custom", models)).toEqual(["llama-3-8b-instruct"]);
});

test("each model shows once, with its shortest id", () => {
  const models = [
    model("gemini-3.8-flash-001", "Gemini 3.8 Flash"),
    model("gemini-3.8-flash", "Gemini 3.8 Flash"),
    model("gemini-3.8-flash", "Gemini 3.8 Flash"),
  ];
  expect(idsOf("gemini", models)).toEqual(["gemini-3.8-flash"]);
});

test("a dated version hides behind its alias, but stays without one", () => {
  const ids = ["gpt-5-2026-01-02", "gpt-5", "gpt-6-2026-03-04"];
  expect(
    idsOf(
      "openai",
      ids.map((id) => model(id)),
    ),
  ).toEqual(["gpt-5", "gpt-6-2026-03-04"]);
});
