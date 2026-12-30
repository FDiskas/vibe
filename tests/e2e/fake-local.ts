/** A device with WebGPU and downloaded local models, whose answers the test writes. */
import type { BrowserContext } from "playwright";
import { curatedModelsFor, embeddingModel } from "@/features/local/curated-models";
import { modelCache } from "@/features/local/local-model";
import type { WorkerTask } from "@/features/local/worker-messages";

export interface LocalCall {
  readonly model: string;
  readonly system: string;
  readonly user: string;
  readonly at: number;
}

/** A download that the test moves by hand. The page asks for it again and again. */
export interface ScriptedDownload {
  /** The part of the model that arrived, from 0 to 1. */
  share: number;
  /** Ends the current attempt. The next attempt starts after the test clears it. */
  failure: { readonly error: string; readonly stage: "network" | "storage" | "download" } | null;
  isDone: boolean;
}

export interface FakeLocal {
  /** Null downloads each model at once. */
  download: ScriptedDownload | null;
  /** The models whose download began, one entry for each attempt. */
  readonly attempts: string[];
  readonly calls: LocalCall[];
  delayMs: number;
  /** Answers one request. A thrown error becomes the error of the model. */
  answer: (call: LocalCall) => object | string;
  /** The models that a worker was asked to load, for an answer or for a check. */
  readonly loads: string[];
  /** A model that the graphics card cannot load, with the error that it gives. */
  readonly broken: Map<string, string>;
  /** The most requests that ran at the same time. */
  mostAtOnce: number;
}

const ANSWERS: ReadonlyArray<readonly [marker: string, answer: object]> = [
  ["proposedDescription", { reply: "Vietinis atsakymas.", proposedDescription: null }],
  ["cancelReason", { reply: "Vietinis atsakymas.", suggestedDecision: null, cancelReason: null }],
  ["Name this product idea", { title: "Vietinis pavadinimas" }],
  ["vectors null", { vectors: null, related: [] }],
];

/** The ordinary answer for each kind of task. */
export const usualAnswer = ({ system }: LocalCall): object =>
  ANSWERS.find(([marker]) => system.includes(marker))?.[1] ?? { notes: ["Pastaba"] };

const FAKE_MODEL_BYTES = "1000000";
const DOWNLOAD_STEPS = 5;

export interface FakeDevice {
  readonly maxBufferSize?: number;
  readonly deviceMemory?: number;
  /** An empty text is what a browser gives for a hidden value. */
  readonly vendor?: string;
  readonly hasWebGpu?: boolean;
}

const ALL_MODELS = [embeddingModel, ...curatedModelsFor({ hasF16: true })].map(({ id }) => id);

interface FakeLocalOptions {
  /** The models on the device. Without a list the device has every verified one. */
  readonly downloaded?: ReadonlyArray<string>;
  readonly device?: FakeDevice;
  /** The test moves each download by hand, through `download`. */
  readonly isScripted?: boolean;
}

export const installFakeLocal = async (
  context: BrowserContext,
  { downloaded = ALL_MODELS, device = {}, isScripted = false }: FakeLocalOptions = {},
): Promise<FakeLocal> => {
  /** The workers that compute now. A real worker stops at once when the app ends it. */
  const active = new Set<string>();
  const local: FakeLocal = {
    download: isScripted ? { share: 0, failure: null, isDone: false } : null,
    attempts: [],
    calls: [],
    delayMs: 100,
    answer: usualAnswer,
    mostAtOnce: 0,
    loads: [],
    broken: new Map(),
  };
  await context.exposeFunction("stopLocally", (worker: string) => void active.delete(worker));
  await context.exposeFunction("readDownload", () => JSON.stringify(local.download));
  await context.exposeFunction("answerLocally", async (worker: string, request: string) => {
    const task = JSON.parse(request) as WorkerTask;
    const { id } = task.model;
    if (task.task === "download") {
      local.attempts.push(id);
      if (local.download) return "";
      await Bun.sleep(local.delayMs);
      return JSON.stringify({ text: FAKE_MODEL_BYTES });
    }
    local.loads.push(id);
    const error = local.broken.get(id);
    if (error) return JSON.stringify({ error, stage: "load" });
    if (task.task === "load") return JSON.stringify({ text: "" });
    const { input } = task;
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
    } catch (problem) {
      return JSON.stringify({
        error: problem instanceof Error ? problem.message : String(problem),
        stage: "run",
      });
    } finally {
      active.delete(worker);
    }
  });
  await context.addInitScript(
    ({ caches: names, bytes, steps, device: fake, cachePrefix, pollMs, hasScript }) => {
      const { maxBufferSize = 2 ** 31, deviceMemory = 16, vendor = "nvidia" } = fake;
      const gpu = {
        requestAdapter: async () => ({
          info: { vendor, architecture: vendor && "lovelace", device: "", description: "" },
          limits: { maxBufferSize, maxStorageBufferBindingSize: maxBufferSize },
          features: new Set(["shader-f16"]),
        }),
      };
      const value = fake.hasWebGpu === false ? undefined : gpu;
      Object.defineProperty(navigator, "gpu", { configurable: true, value });
      Object.defineProperty(navigator, "deviceMemory", { configurable: true, value: deviceMemory });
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
          const send = (data: unknown): void => {
            if (!this.#isStopped) this.dispatchEvent(new MessageEvent("message", { data }));
          };
          const { task, model } = message as {
            task: string;
            model: { id: string; downloadBytes: number };
          };
          if (task === "download")
            for (let step = 1; step < steps; step += 1) {
              const loaded = (model.downloadBytes * step) / steps;
              if (!hasScript) send({ loaded, received: loaded });
            }
          void ask(this.#id, JSON.stringify(message)).then((data) =>
            data ? send(JSON.parse(data)) : this.#followScript(model, send),
          );
        }
        /** Keeps what arrived in the cache, like the real worker, also when the page ends it. */
        async #followScript(
          { id, downloadBytes }: { id: string; downloadBytes: number },
          send: (data: unknown) => void,
        ): Promise<void> {
          const read = Reflect.get(window, "readDownload") as () => Promise<string>;
          const cache = await caches.open(`${cachePrefix}${id}`);
          let first: number | null = null;
          while (!this.#isStopped) {
            const { share, failure, isDone } = JSON.parse(await read()) as {
              share: number;
              failure: object | null;
              isDone: boolean;
            };
            const loaded = Math.round(downloadBytes * share);
            first ??= loaded;
            if (loaded > 0) {
              const headers = { "content-length": String(loaded) };
              await cache.put(`https://huggingface.co/${id}/part`, new Response("", { headers }));
            }
            if (failure) return send(failure);
            send({ loaded, received: loaded - first });
            if (isDone) return send({ text: String(downloadBytes) });
            await new Promise((resolve) => setTimeout(resolve, pollMs));
          }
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
      caches: downloaded.map(modelCache),
      bytes: FAKE_MODEL_BYTES,
      steps: DOWNLOAD_STEPS,
      device,
      cachePrefix: modelCache(""),
      pollMs: 100,
      hasScript: isScripted,
    },
  );
  return local;
};
