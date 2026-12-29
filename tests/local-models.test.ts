import { describe, expect, test } from "bun:test";
import { prebuiltAppConfig } from "@mlc-ai/web-llm";
import { matchCatalog, MAX_MATCHES, searchModels } from "@/features/local/catalog-search";
import {
  curatedModelsFor,
  defaultModelId,
  embeddingModel,
  findCurated,
} from "@/features/local/curated-models";
import { takeCrashedModel } from "@/features/local/crash-guard";
import type { DeviceInfo } from "@/features/local/device-info";
import { parseListing } from "@/features/local/hub-catalog";
import { pickFiles } from "@/features/local/hub-files";
import { nameLocalModel, readKnownModels } from "@/features/local/known-models";
import { nameFromId, type LocalModel } from "@/features/local/local-model";
import {
  activeModelId,
  chooseModel,
  findFallback,
  readChosenId,
} from "@/features/local/model-choice";
import { fitOf, groupByFit } from "@/features/local/model-fit";
import { markFailed, markWorking, readHealth } from "@/features/local/model-health";
import { buildPrompt } from "@/features/local/prompt";
import { WEBLLM_LIBRARY_HASHES, webllmModelId } from "@/features/local/webllm-files";
import { localBlocker, reasons, routeJob } from "@/features/routing/policy";
import { readSettings } from "@/features/settings/setting-store";
import { useMemoryStorage } from "./memory-storage";

const GIB = 2 ** 30;
const DESKTOP: DeviceInfo = {
  blocker: null,
  vendor: "nvidia",
  architecture: "lovelace",
  description: null,
  maxBufferBytes: 2 * GIB,
  maxBindingBytes: 2 * GIB,
  hasF16: true,
  memoryGb: 32,
  cores: 28,
  isPhone: false,
};
const PHONE: DeviceInfo = { ...DESKTOP, vendor: "qualcomm", memoryGb: 8, cores: 8, isPhone: true };
const NO_GPU: DeviceInfo = { ...DESKTOP, blocker: "naršyklė neturi WebGPU" };

const curated = (name: string): LocalModel =>
  curatedModelsFor(DESKTOP).find((model) => model.name === name)!;
const QWEN_9B = curated("Qwen3.5 9B");
const QWEN_4B = curated("Qwen3.5 4B");
const QWEN_2B = curated("Qwen3.5 2B");
const unverified = (changes: Partial<LocalModel> = {}): LocalModel => ({
  ...QWEN_2B,
  id: "someone/Some-Chat-ONNX",
  name: "Some Chat",
  ...changes,
});

describe("the fit of a model is an advice", () => {
  test("a strong computer gets every verified model as recommended, the best one first", () => {
    const [first, ...others] = groupByFit(curatedModelsFor(DESKTOP), DESKTOP);
    expect(others).toEqual([]);
    expect(first?.fit).toBe("recommended");
    expect(first?.models[0]).toBe(QWEN_9B);
  });
  test("a phone shows the 9B model as risky, with the size, the memory and the battery", () => {
    const { fit, badge, reason } = fitOf(QWEN_9B, PHONE);
    expect(fit).toBe("risky");
    expect(badge).toBe("Rizikinga: gali neužtekti atminties");
    expect(reason).toMatch(/atsisiuntimas .* GB, atminties .* GB \(įvertis\), .*baterija/);
  });
  test("without WebGPU every model names the concrete reason", () => {
    expect(fitOf(QWEN_2B, NO_GPU)).toEqual({
      fit: "unsupported",
      badge: "Nepalaikoma: nėra WebGPU",
      reason: "Priežastis: naršyklė neturi WebGPU.",
    });
  });
  test("only a buffer above the limit of the adapter blocks a model on a working device", () => {
    const model = unverified({ largestBufferBytes: GIB });
    expect(fitOf(model, { ...DESKTOP, maxBufferBytes: GIB }).fit).not.toBe("unsupported");
    const { fit, reason } = fitOf(model, { ...DESKTOP, maxBufferBytes: GIB - 1 });
    expect(fit).toBe("unsupported");
    expect(reason).toContain("buferio");
  });
  test("a model outside the verified list is never recommended", () => {
    expect(fitOf(unverified(), DESKTOP).fit).toBe("works");
  });
  test("a hidden buffer limit makes a large model risky, not impossible", () => {
    expect(fitOf(QWEN_9B, { ...DESKTOP, maxBufferBytes: null }).fit).toBe("risky");
  });
});

describe("the choice of the model", () => {
  useMemoryStorage();

  test("without a choice the device keeps the model of the earlier versions", () => {
    const base = { memoryGb: 8, cores: 12, maxBufferBytes: 3e9, isPhone: false };
    expect(defaultModelId(base)).toBe("onnx-community/Qwen3.5-4B-ONNX-OPT");
    expect(defaultModelId({ ...base, isPhone: true })).toBe("onnx-community/Qwen3.5-2B-ONNX-OPT");
    expect(defaultModelId({ ...base, memoryGb: 4 })).toBe("onnx-community/Qwen3.5-0.8B-ONNX-OPT");
    expect(defaultModelId({ ...base, memoryGb: null, cores: null })).toContain("4B");
  });
  test("the pick wins over the default, but nothing runs without WebGPU", () => {
    expect(activeModelId(PHONE, QWEN_9B.id)).toBe(QWEN_9B.id);
    expect(activeModelId(NO_GPU, QWEN_9B.id)).toBeNull();
  });
  test("a picked model of the catalog keeps its name and details without a network", () => {
    chooseModel(unverified());
    expect(readChosenId()).toBe("someone/Some-Chat-ONNX");
    expect(readKnownModels()).toEqual([unverified()]);
    expect(nameLocalModel("someone/Some-Chat-ONNX")).toBe("Some Chat");
  });
  test("the button names the picked model", () => {
    const settings = readSettings([]);
    expect(routeJob("summary", settings, null, QWEN_9B.id).models.local).toBe(QWEN_9B.id);
    expect(nameLocalModel(QWEN_9B.id)).toBe("Qwen3.5 9B");
  });
  test("a model without vision leaves the images to another tier", () => {
    expect(localBlocker("image-description", QWEN_9B.id)).toBe(reasons.vision);
    expect(localBlocker("image-description", QWEN_4B.id)).toBeNull();
    expect(localBlocker("embeddings", embeddingModel.id)).toBeNull();
  });
});

const fallbackFrom = (failed: LocalModel, installed: ReadonlyArray<LocalModel>) =>
  findFallback({
    failed,
    device: DESKTOP,
    health: readHealth(),
    isInstalled: (id) => installed.some((model) => model.id === id),
  });

describe("a failed model", () => {
  useMemoryStorage();
  test("goes back to the model that worked before", () => {
    markWorking(QWEN_2B.id);
    markWorking(QWEN_4B.id);
    markFailed(QWEN_9B.id, "Out of memory");
    expect(fallbackFrom(QWEN_9B, [QWEN_2B, QWEN_4B])).toBe(QWEN_4B);
    expect(fallbackFrom(QWEN_9B, [QWEN_2B])).toBe(QWEN_2B);
  });
  test("goes to the next lighter model when nothing worked before", () => {
    markFailed(QWEN_9B.id, "Out of memory");
    const next = fallbackFrom(QWEN_9B, []);
    expect(next!.memoryBytes).toBeLessThan(QWEN_9B.memoryBytes);
  });
  test("has no replacement when every lighter model failed too", () => {
    for (const { id } of curatedModelsFor(DESKTOP)) markFailed(id, "Lost");
    expect(fallbackFrom(QWEN_9B, [QWEN_4B])).toBeNull();
  });
  test("keeps its error until the user picks it again", () => {
    markWorking(QWEN_9B.id);
    markFailed(QWEN_9B.id, "Out of memory");
    expect(readHealth().failures[QWEN_9B.id]?.error).toBe("Out of memory");
    expect(readHealth().working).not.toContain(QWEN_9B.id);
    chooseModel(QWEN_9B);
    expect(readHealth().failures[QWEN_9B.id]).toBeUndefined();
  });
  test("a note that stays after a crash names the model one time", () => {
    localStorage.setItem("vibe.running-local-model", QWEN_9B.id);
    expect(takeCrashedModel()).toBe(QWEN_9B.id);
    expect(takeCrashedModel()).toBeNull();
  });
  test("a damaged record counts as an empty one", () => {
    localStorage.setItem("vibe.local-model-health", "{");
    expect(readHealth()).toEqual({ working: [], failures: {} });
  });
});

const catalogEntry = (index: number) => ({
  id: `org/chat-${index}`,
  name: `chat ${index}`,
  vision: index % 2 === 0,
  downloads: index,
});

describe("the live catalog", () => {
  test("a search finds names and the word vision", () => {
    const models = curatedModelsFor(DESKTOP);
    expect(searchModels(models, "QWEN 9b")).toEqual([QWEN_9B]);
    expect(searchModels(models, "vision").every(({ vision }) => vision)).toBeTrue();
    expect(searchModels(models, "vision")).not.toContain(QWEN_9B);
    expect(searchModels(models, "")).toHaveLength(models.length);
  });
  test("nothing of the registry shows without a search, and a search shows a limited part", () => {
    const catalog = Array.from({ length: MAX_MATCHES + 3 }, (_, index) => catalogEntry(index));
    expect(matchCatalog(catalog, " ", [])).toEqual({ entries: [], hiddenCount: 0 });
    const { entries, hiddenCount } = matchCatalog(catalog, "chat", [{ id: "org/chat-0" }]);
    expect(entries).toHaveLength(MAX_MATCHES);
    expect(entries[0]?.id).toBe("org/chat-1");
    expect(hiddenCount).toBe(2);
  });
  test("only an open chat model with files for the library is listed", () => {
    const siblings = [{ rfilename: "onnx/model_q4f16.onnx" }];
    const good = { downloads: 5, gated: false, tags: ["conversational"], siblings };
    const listing = [
      { ...good, id: "org/Good-ONNX" },
      { ...good, id: "org/Gated", gated: "manual" },
      { ...good, id: "org/Base", tags: [] },
      { ...good, id: "org/Good-GGUF", siblings: [{ rfilename: "model.gguf" }] },
    ];
    expect(parseListing(listing, false)).toEqual([
      { id: "org/Good-ONNX", name: "Good", vision: false, downloads: 5 },
    ]);
  });
  test("the files follow the abilities of the graphics card", () => {
    const files = [
      { path: "onnx/model_q4.onnx", size: 10 },
      { path: "onnx/model_q4f16.onnx", size: 1 },
      { path: "onnx/model_q4f16.onnx_data", size: 4 },
      { path: "onnx/model_q4f16.onnx_data_1", size: 3 },
    ];
    expect(pickFiles(files, { vision: false, hasF16: true })).toMatchObject({
      dtype: "q4f16",
      downloadBytes: 8,
    });
    expect(pickFiles(files, { vision: false, hasF16: false })?.dtype).toBe("q4");
    expect(pickFiles(files, { vision: true, hasF16: true })).toBeNull();
    expect(pickFiles([], { vision: false, hasF16: true })).toBeNull();
  });
  test("a repository becomes a readable name", () => {
    expect(nameFromId("onnx-community/Llama-3.2-1B-Instruct-ONNX")).toBe("Llama 3.2 1B Instruct");
    expect(nameFromId("mlc-ai/Qwen3-8B-q4f16_1-MLC")).toBe("Qwen3 8B q4f16 1");
  });
});

test("every WebLLM model of the list exists in the pinned library, with a hash", () => {
  const models = [true, false].flatMap((hasF16) =>
    curatedModelsFor({ hasF16 }).filter(({ runtime }) => runtime === "webllm"),
  );
  expect(models).toHaveLength(2);
  for (const { id } of models) {
    const record = prebuiltAppConfig.model_list.find((item) => item.model_id === webllmModelId(id));
    expect(record?.model).toBe(`https://huggingface.co/${id}`);
    expect(WEBLLM_LIBRARY_HASHES[webllmModelId(id)]).toStartWith("sha256-");
    expect(findCurated(id)).toBeDefined();
  }
});

test("a chat template that refuses a system message gets its text from the user", () => {
  const input = { system: "Rules", user: "Question", images: [], maxTokens: 1 };
  const strict = buildPrompt(input, (messages) => {
    if (messages.some(({ role }) => role === "system")) throw new Error("No system role");
    return JSON.stringify(messages);
  });
  expect(JSON.parse(strict)).toEqual([{ role: "user", content: "Rules\n\nQuestion" }]);
});
