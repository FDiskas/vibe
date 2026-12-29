import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { ConnectionError, stageOfDownloadError } from "@/features/local/connection";
import { curatedModelsFor } from "@/features/local/curated-models";
import {
  describeActivity,
  describeBlocker,
  describeRemaining,
  percentOf,
} from "@/features/local/describe-download";
import { forgetNote, readNote, writeNote } from "@/features/local/download-notes";
import type { Download } from "@/features/local/download-store";
import { PART_BYTES } from "@/features/local/file-parts";
import { modelFetch } from "@/features/local/model-fetch";
import { measureCache } from "@/features/local/stored-bytes";
import { createTransferMeter } from "@/features/local/transfer-meter";
import type { TransferProgress } from "@/features/local/worker-messages";
import { useMemoryStorage } from "./memory-storage";

const MODEL_ID = "org/model";
const URL_OF_FILE = `https://huggingface.co/${MODEL_ID}/resolve/main/onnx/model.onnx_data`;
const FILE = new Uint8Array(PART_BYTES * 2 + 1000).map((_, index) => index % 251);
const CHUNK_BYTES = 1024 * 1024;

const keyOf = (key: RequestInfo | URL): string => (key instanceof Request ? key.url : String(key));

const createCache = (): Cache => {
  const files = new Map<string, Response>();
  const cache = {
    match: async (key: RequestInfo) => files.get(keyOf(key))?.clone(),
    put: async (key: RequestInfo, response: Response) => {
      const body = await response.arrayBuffer();
      files.set(keyOf(key), new Response(body, { headers: response.headers }));
    },
    delete: async (key: RequestInfo) => files.delete(keyOf(key)),
    keys: async () => [...files.keys()].map((key) => new Request(key)),
  };
  return cache as unknown as Cache;
};

interface FakeHub {
  readonly ranges: Array<string | null>;
  version: string;
  file: Uint8Array;
  /** The connection breaks after this many bytes of the next answer. */
  breakAfter: number | null;
  supportsRanges: boolean;
}

let hub: FakeHub;
const originalFetch = globalThis.fetch;

const bodyOf = (bytes: Uint8Array, breakAfter: number | null): ReadableStream<Uint8Array> => {
  let sent = 0;
  return new ReadableStream({
    pull(controller) {
      if (breakAfter !== null && sent >= breakAfter) return controller.error(new TypeError("lost"));
      if (sent >= bytes.byteLength) return controller.close();
      const end = Math.min(sent + CHUNK_BYTES, breakAfter ?? Infinity, bytes.byteLength);
      controller.enqueue(bytes.slice(sent, end));
      sent = end;
    },
  });
};

beforeEach(() => {
  hub = { ranges: [], version: '"v1"', file: FILE, breakAfter: null, supportsRanges: true };
  const answer = async (_: unknown, init?: RequestInit): Promise<Response> => {
    const range = new Headers(init?.headers).get("range");
    hub.ranges.push(range);
    const first = hub.supportsRanges ? Number(range?.match(/\d+/)?.[0] ?? 0) : 0;
    const bytes = hub.file.slice(first);
    const body = bodyOf(bytes, hub.breakAfter);
    hub.breakAfter = null;
    return new Response(body, {
      status: first > 0 ? 206 : 200,
      headers: { "content-length": String(bytes.byteLength), etag: hub.version },
    });
  };
  globalThis.fetch = Object.assign(answer, originalFetch);
});
afterEach(() => {
  globalThis.fetch = originalFetch;
});

const download = async (cache: Cache) => {
  let last: TransferProgress = { loaded: 0, received: 0 };
  const read = modelFetch(MODEL_ID, cache, true, (progress) => {
    last = progress;
  });
  const response = await read(URL_OF_FILE);
  const bytes = new Uint8Array(await response.arrayBuffer());
  return { bytes, last };
};

const interruptAt = async (cache: Cache, bytes: number): Promise<void> => {
  hub.breakAfter = bytes;
  await expect(download(cache)).rejects.toBeInstanceOf(ConnectionError);
};

describe("a large file", () => {
  test("continues from the exact byte where the connection broke", async () => {
    const cache = createCache();
    const kept = PART_BYTES + 5000;
    await interruptAt(cache, kept);
    expect(await measureCache(cache)).toBe(kept);
    const { bytes, last } = await download(cache);
    expect(hub.ranges).toEqual([null, `bytes=${kept}-`]);
    expect(Bun.hash(bytes)).toBe(Bun.hash(FILE));
    expect(last).toEqual({ loaded: FILE.byteLength, received: FILE.byteLength - kept });
  });
  test("starts again when the file changed in the meantime", async () => {
    const cache = createCache();
    await interruptAt(cache, PART_BYTES + 5000);
    hub.version = '"v2"';
    hub.file = FILE.map((byte) => byte + 1);
    expect(Bun.hash((await download(cache)).bytes)).toBe(Bun.hash(hub.file));
    expect(await measureCache(cache)).toBe(FILE.byteLength);
  });
  test("starts again when the server cannot continue", async () => {
    const cache = createCache();
    await interruptAt(cache, 5000);
    hub.supportsRanges = false;
    expect(Bun.hash((await download(cache)).bytes)).toBe(Bun.hash(FILE));
  });
  test("is read without the network after it is complete", async () => {
    const cache = createCache();
    await download(cache);
    const read = modelFetch(MODEL_ID, cache, false, () => {});
    const stored = await read(URL_OF_FILE);
    expect(stored.headers.get("content-length")).toBe(String(FILE.byteLength));
    expect(Bun.hash(await stored.arrayBuffer())).toBe(Bun.hash(FILE));
    expect(hub.ranges).toHaveLength(1);
  });
  test("is not given to a model while a part is missing", async () => {
    const cache = createCache();
    await interruptAt(cache, PART_BYTES);
    const response = await modelFetch(MODEL_ID, cache, false, () => {})(URL_OF_FILE);
    expect(response.status).toBe(404);
  });
});

test("a file of an earlier version of the app stays in use as it is", async () => {
  const cache = createCache();
  await cache.put(URL_OF_FILE, new Response("old", { headers: { "content-length": "3" } }));
  const { bytes, last } = await download(cache);
  expect(new TextDecoder().decode(bytes)).toBe("old");
  expect(last).toEqual({ loaded: 3, received: 0 });
  expect(hub.ranges).toEqual([]);
});

test("a file that is read twice counts one time", async () => {
  const cache = createCache();
  await download(cache);
  let last = 0;
  const read = modelFetch(MODEL_ID, cache, true, ({ loaded }) => {
    last = loaded;
  });
  await read(URL_OF_FILE);
  await read(URL_OF_FILE);
  expect(last).toBe(FILE.byteLength);
});

const wrap = (cause: unknown) => new Error("library", { cause });

test("a wrapped error still tells its stage", () => {
  expect(stageOfDownloadError(wrap(new ConnectionError("lost")))).toBe("network");
  expect(stageOfDownloadError(wrap(new DOMException("", "QuotaExceededError")))).toBe("storage");
  expect(stageOfDownloadError(new Error("404"))).toBe("download");
});

const MB = 1e6;

const createClock = () => {
  let now = 0;
  return { read: () => now, pass: (ms: number) => void (now += ms) };
};

describe("the meter of a download", () => {
  test("stored bytes count as progress, but not as speed", () => {
    const clock = createClock();
    const meter = createTransferMeter(100 * MB, clock.read);
    meter.record({ loaded: 100 * MB, received: 0 });
    clock.pass(2000);
    meter.record({ loaded: 104 * MB, received: 4 * MB });
    expect(meter.read()).toEqual({ loadedBytes: 104 * MB, bytesPerSecond: 2 * MB });
  });
  test("a new attempt never moves the progress back", () => {
    const meter = createTransferMeter(0, createClock().read);
    meter.record({ loaded: 50 * MB, received: 50 * MB });
    meter.restart();
    meter.record({ loaded: 1 * MB, received: 0 });
    expect(meter.read().loadedBytes).toBe(50 * MB);
  });
  test("the speed disappears when no bytes arrive", () => {
    const clock = createClock();
    const meter = createTransferMeter(0, clock.read);
    meter.record({ loaded: 0, received: 0 });
    clock.pass(2000);
    meter.record({ loaded: MB, received: MB });
    clock.pass(11_000);
    expect(meter.read().bytesPerSecond).toBeNull();
  });
});

const [MODEL] = curatedModelsFor({ hasF16: true });
const inPhase = (phase: Download["phase"], share = 0.345): Download => ({
  model: MODEL!,
  phase,
  loadedBytes: MODEL!.downloadBytes * share,
  bytesPerSecond: null,
  cancel: () => {},
});

describe("the words about a download", () => {
  test("only the end says 100 %", () => {
    expect(percentOf(inPhase("downloading", 0.345))).toBe(34);
    expect(percentOf(inPhase("downloading", 1.2))).toBe(99);
    expect(percentOf(inPhase("checking", 0.98))).toBe(100);
  });
  test("a waiting button names the reason and the percent only while the download runs", () => {
    expect(describeBlocker(inPhase("downloading"))).toBe("Modelis atsisiunčiamas: 34 %");
    expect(describeBlocker(inPhase("queued", 0))).toBe(
      "Modelis atsisiunčiamas: 0 %, laukia eilėje",
    );
    expect(describeBlocker(inPhase("finished"))).toBeNull();
    expect(describeBlocker(inPhase("stopped"))).toBeNull();
  });
  test("the time left has whole minutes", () => {
    expect(describeRemaining(0)).toBe("liko iki 1 min.");
    expect(describeRemaining(60_001)).toBe("liko ~2 min.");
    expect(describeRemaining(3_600_000)).toBe("liko ~1 val. 0 min.");
  });
  test("without a speed there is no invented time", () => {
    expect(describeActivity(inPhase("downloading"))).toBe("Laukiama duomenų…");
  });
});

describe("the note about a stopped download", () => {
  useMemoryStorage();
  const NOTE = { reason: "failed", message: "Neužteko vietos.", replacedBy: null } as const;
  test("stays until the next attempt", () => {
    writeNote("a", NOTE);
    writeNote("b", { ...NOTE, reason: "cancelled" });
    forgetNote("a");
    expect(readNote("a")).toBeNull();
    expect(readNote("b")?.reason).toBe("cancelled");
  });
  test("a damaged record counts as an empty one", () => {
    localStorage.setItem("vibe.download-notes", "{");
    expect(readNote("a")).toBeNull();
  });
});
