import { afterEach, beforeEach } from "bun:test";
import type { LocalInput, WorkerTask } from "@/features/local/worker-messages";
import { createMemoryCaches } from "./fake-provider";
import { useMemoryStorage } from "./memory-storage";

export interface FakeWorker {
  /** What the model got, in order. */
  readonly inputs: LocalInput[];
  answer: object;
}

/** A downloaded local model for each test of a group. Its answers come from the test. */
export const useFakeWorker = (): FakeWorker => {
  useMemoryStorage();
  const fake: FakeWorker = { inputs: [], answer: {} };
  const names = ["caches", "Worker", "document", "window"] as const;
  const originals = names.map((name) => Object.getOwnPropertyDescriptor(globalThis, name));

  class AnsweringWorker extends EventTarget {
    postMessage(task: WorkerTask): void {
      if (task.task !== "answer") return;
      fake.inputs.push(task.input);
      const data = { text: JSON.stringify(fake.answer) };
      queueMicrotask(() => this.dispatchEvent(new MessageEvent("message", { data })));
    }
    terminate(): void {}
  }

  beforeEach(async () => {
    fake.inputs.length = 0;
    const memory = createMemoryCaches();
    await memory.put("/local-model-ready", new Response("1"));
    const page = Object.assign(new EventTarget(), { visibilityState: "visible" });
    const values = { caches: memory, Worker: AnsweringWorker, document: page, window: page };
    for (const [name, value] of Object.entries(values))
      Object.defineProperty(globalThis, name, { configurable: true, value });
  });
  afterEach(() => {
    for (const [index, name] of names.entries()) {
      const original = originals[index];
      if (original) Object.defineProperty(globalThis, name, original);
      else Reflect.deleteProperty(globalThis, name);
    }
  });
  return fake;
};
