import { useEffect, useState } from "react";
import {
  inspectDevice,
  modelCache,
  models,
  type Device,
  type LocalInput,
  type WorkerOutput,
} from "./models";
let detected: Promise<Device> | undefined;
export const detectDevice = (): Promise<Device> => (detected ??= inspectDevice());

const UNCHECKED: Device = { model: null, reason: "Tikrinama WebGPU…" };
export const isDeviceChecked = (device: Device): boolean => device !== UNCHECKED;

export function useDevice() {
  const [device, set] = useState(UNCHECKED);
  useEffect(() => {
    void detectDevice().then(set);
  }, []);
  return device;
}
const marker = "/local-model-ready";
export async function installed(id: string) {
  const response = await caches.match(marker, { cacheName: modelCache(id) });
  return response ? Number(await response.text()) : 0;
}
/** Null until the browser answers. */
export function useInstalled(id: string): boolean | null {
  const [state, setState] = useState<{ id: string; isInstalled: boolean } | null>(null);
  useEffect(() => {
    let isCurrent = true;
    if (typeof caches === "undefined" || !id) return undefined;
    void installed(id).then((size) => {
      if (isCurrent) setState({ id, isInstalled: size > 0 });
    });
    return () => {
      isCurrent = false;
    };
  }, [id]);
  return state?.id === id ? state.isInstalled : null;
}
export async function removeModel(id: string) {
  await caches.delete(modelCache(id));
}
export async function runWorker(
  id: string,
  signal: AbortSignal,
  input?: LocalInput,
  progress?: (bytes: number) => void,
) {
  if (!Object.hasOwn(models, id)) throw new Error("Nežinomas vietinis modelis.");
  if (input && !(await installed(id)))
    throw new Error("Pirmiausia atsisiųskite modelį DI nustatymuose.");
  signal.throwIfAborted();
  const worker = new Worker("/inference/worker.js", { type: "module" });
  try {
    const result = await new Promise<string>((resolve, reject) => {
      signal.addEventListener("abort", () => reject(signal.reason), { once: true });
      worker.addEventListener("error", (e) =>
        reject(new Error(e.message || "Nepavyko paleisti vietinio modelio.")),
      );
      worker.addEventListener("message", ({ data }: MessageEvent<WorkerOutput>) => {
        if ("loaded" in data) progress?.(data.loaded);
        else if ("error" in data) reject(new Error(data.error));
        else resolve(data.text);
      });
      worker.postMessage({ id, input }, []);
    });
    if (!input) {
      const cache = await caches.open(modelCache(id));
      await cache.put(marker, new Response(result));
    }
    return result;
  } finally {
    worker.terminate();
  }
}
