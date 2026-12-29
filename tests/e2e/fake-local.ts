/** A device with WebGPU and downloaded local models, whose answers the test writes. */
import type { BrowserContext } from "playwright";
import { embedding, modelCache, models } from "@/features/local/models";

export interface LocalCall {
  readonly model: string;
  readonly system: string;
  readonly user: string;
  readonly at: number;
}

export interface FakeLocal {
  readonly calls: LocalCall[];
  delayMs: number;
  /** Answers one request. A thrown error becomes the error of the model. */
  answer: (call: LocalCall) => object | string;
  /** The most requests that ran at the same time. */
  mostAtOnce: number;
}

const ANSWERS: ReadonlyArray<readonly [marker: string, answer: object]> = [
  ["proposedDescription", { reply: "Vietinis atsakymas.", proposedDescription: null }],
  ["cancelReason", { reply: "Vietinis atsakymas.", suggestedDecision: null, cancelReason: null }],
  ["vectors null", { vectors: null, related: [] }],
];

/** The ordinary answer for each kind of task. */
export const usualAnswer = ({ system }: LocalCall): object =>
  ANSWERS.find(([marker]) => system.includes(marker))?.[1] ?? { notes: ["Pastaba"] };

const FAKE_MODEL_BYTES = "1000000";

export const installFakeLocal = async (
  context: BrowserContext,
  { isDownloaded = true }: { readonly isDownloaded?: boolean } = {},
): Promise<FakeLocal> => {
  /** The workers that compute now. A real worker stops at once when the app ends it. */
  const active = new Set<string>();
  const local: FakeLocal = { calls: [], delayMs: 100, answer: usualAnswer, mostAtOnce: 0 };
  await context.exposeFunction("stopLocally", (worker: string) => void active.delete(worker));
  await context.exposeFunction("answerLocally", async (worker: string, request: string) => {
    const { id, input } = JSON.parse(request);
    const call: LocalCall = {
      model: id,
      system: input.system,
      user: input.user,
      at: Date.now(),
    };
    local.calls.push(call);
    active.add(worker);
    local.mostAtOnce = Math.max(local.mostAtOnce, active.size);
    try {
      await Bun.sleep(local.delayMs);
      if (input.sentences && local.answer === usualAnswer) {
        const vectors = input.sentences.map(() => [1, 0]);
        return JSON.stringify({ text: JSON.stringify({ vectors, related: null }) });
      }
      const answer = local.answer(call);
      return JSON.stringify({ text: typeof answer === "string" ? answer : JSON.stringify(answer) });
    } catch (error) {
      return JSON.stringify({ error: error instanceof Error ? error.message : String(error) });
    } finally {
      active.delete(worker);
    }
  });
  await context.addInitScript(
    ({ caches: names, bytes }) => {
      const gpu = {
        requestAdapter: async () => ({
          limits: { maxBufferSize: 4e9 },
          features: new Set(["shader-f16"]),
        }),
      };
      Object.defineProperty(navigator, "gpu", { configurable: true, value: gpu });
      Object.defineProperty(navigator, "deviceMemory", { configurable: true, value: 16 });
      Object.defineProperty(navigator, "hardwareConcurrency", { configurable: true, value: 12 });
      if (window.isSecureContext) {
        for (const name of names) {
          void caches
            .open(name)
            .then((cache) => cache.put("/local-model-ready", new Response(bytes)));
        }
      }
      const RealWorker = window.Worker;
      class LocalWorker extends EventTarget {
        #isStopped = false;
        readonly #id = crypto.randomUUID();
        postMessage(message: unknown): void {
          const ask = Reflect.get(window, "answerLocally") as (
            worker: string,
            request: string,
          ) => Promise<string>;
          void ask(this.#id, JSON.stringify(message)).then((data) => {
            if (this.#isStopped) return;
            this.dispatchEvent(new MessageEvent("message", { data: JSON.parse(data) }));
          });
        }
        terminate(): void {
          this.#isStopped = true;
          void (Reflect.get(window, "stopLocally") as (worker: string) => void)(this.#id);
        }
      }
      window.Worker = new Proxy(RealWorker, {
        construct: (target, [url, options]) =>
          String(url).includes("/inference/")
            ? (new LocalWorker() as unknown as Worker)
            : new target(url, options),
      });
    },
    {
      caches: isDownloaded ? [embedding, ...Object.keys(models)].map(modelCache) : [],
      bytes: FAKE_MODEL_BYTES,
    },
  );
  return local;
};
