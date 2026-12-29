export interface DeviceInfo {
  /** Why no local model can run here, or null when WebGPU works. */
  readonly blocker: string | null;
  /** Null for each value that the browser hides. */
  readonly vendor: string | null;
  readonly architecture: string | null;
  readonly description: string | null;
  readonly maxBufferBytes: number | null;
  readonly maxBindingBytes: number | null;
  readonly hasF16: boolean | null;
  readonly memoryGb: number | null;
  readonly cores: number | null;
  readonly isPhone: boolean;
}

export const isPhone = (): boolean => /Android|iPhone|iPad|Mobile/i.test(navigator.userAgent);

const NO_WEBGPU = "naršyklė neturi WebGPU";
const NOT_SECURE = "WebGPU veikia tik per saugų ryšį (HTTPS)";
const NO_ADAPTER = "naršyklė nerado WebGPU tinkamos vaizdo plokštės";
const NO_STORAGE = "naršyklė neleidžia saugoti modelių failų";

const describeAdapter = ({ info, limits, features }: GPUAdapter) => ({
  // A browser returns an empty text for a value that it hides.
  vendor: info?.vendor || null,
  architecture: info?.architecture || null,
  description: info?.description || info?.device || null,
  maxBufferBytes: limits.maxBufferSize ?? null,
  maxBindingBytes: limits.maxStorageBufferBindingSize ?? null,
  hasF16: features.has("shader-f16"),
});

const NO_DETAILS = {
  vendor: null,
  architecture: null,
  description: null,
  maxBufferBytes: null,
  maxBindingBytes: null,
  hasF16: null,
};

const findBlocker = (adapter: GPUAdapter | null): string | null => {
  if (!globalThis.isSecureContext) return NOT_SECURE;
  if (!("gpu" in navigator) || !navigator.gpu) return NO_WEBGPU;
  if (!adapter) return NO_ADAPTER;
  return typeof caches === "undefined" || typeof Worker === "undefined" ? NO_STORAGE : null;
};

const requestAdapter = async (): Promise<GPUAdapter | null> => {
  try {
    return (await navigator.gpu?.requestAdapter()) ?? null;
  } catch {
    return null;
  }
};

export const inspectDevice = async (): Promise<DeviceInfo> => {
  const { deviceMemory, hardwareConcurrency } = navigator as Navigator & { deviceMemory?: number };
  const adapter = await requestAdapter();
  return {
    ...(adapter ? describeAdapter(adapter) : NO_DETAILS),
    blocker: findBlocker(adapter),
    memoryGb: deviceMemory ?? null,
    cores: hardwareConcurrency || null,
    isPhone: isPhone(),
  };
};

export interface StorageRoom {
  readonly quotaBytes: number;
  readonly freeBytes: number;
}

/** What the browser says about its own storage. It can round or limit both numbers. */
export const readStorageRoom = async (): Promise<StorageRoom | null> => {
  try {
    const { quota, usage = 0 } = await navigator.storage.estimate();
    return quota === undefined
      ? null
      : { quotaBytes: quota, freeBytes: Math.max(0, quota - usage) };
  } catch {
    return null;
  }
};
