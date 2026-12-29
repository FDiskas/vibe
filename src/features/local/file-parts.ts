import { ConnectionError, fetchFromHub } from "./connection";
import { exactSizeOf, receiveBody, sizeOf, storeFile, type ByteCounter } from "./store-file";

/** An interruption loses less than one part. The worker keeps one part in memory. */
export const PART_BYTES = 16 * 2 ** 20;
const PART_PARAMETER = "vibe-part";
const TOTAL_HEADER = "x-file-bytes";
const VERSION_HEADER = "x-file-version";

/** The beginning of a large file, or all of it, as parts that follow each other in the cache. */
interface StoredParts {
  readonly count: number;
  readonly bytes: number;
  readonly totalBytes: number;
  /** The ETag of the file, or an empty text when the server does not tell it. */
  readonly version: string;
}

const NO_PARTS: StoredParts = { count: 0, bytes: 0, totalBytes: 0, version: "" };

const partKey = (key: string, index: number): string => {
  const url = new URL(key);
  url.searchParams.set(PART_PARAMETER, String(index));
  return url.href;
};

const readParts = async (cache: Cache, key: string): Promise<StoredParts> => {
  let parts = NO_PARTS;
  for (;;) {
    const part = await cache.match(partKey(key, parts.count));
    if (!part) return parts;
    parts = {
      count: parts.count + 1,
      bytes: parts.bytes + sizeOf(part),
      totalBytes: Number(part.headers.get(TOTAL_HEADER)),
      version: part.headers.get(VERSION_HEADER) ?? "",
    };
  }
};

const removeParts = async (cache: Cache, key: string, { count }: StoredParts): Promise<void> => {
  // From the end, so an interruption never leaves a hole at the beginning.
  for (let index = count - 1; index >= 0; index -= 1) await cache.delete(partKey(key, index));
};

const joinParts = (cache: Cache, key: string, { count, bytes }: StoredParts): Response => {
  let index = 0;
  const stream = new ReadableStream<Uint8Array>(
    {
      async pull(controller) {
        if (index === count) return controller.close();
        const part = await cache.match(partKey(key, index));
        if (!part) throw new Error("Trūksta modelio failo dalies.");
        index += 1;
        controller.enqueue(new Uint8Array(await part.arrayBuffer()));
      },
    },
    { highWaterMark: 0 },
  );
  return new Response(stream, { headers: { "content-length": String(bytes) } });
};

/** A complete file of this device, or null. Files of earlier versions of the app are in one piece. */
export const openStoredFile = async (cache: Cache, key: string): Promise<Response | null> => {
  const whole = await cache.match(key);
  if (whole) return whole;
  const parts = await readParts(cache, key);
  return parts.count > 0 && parts.bytes === parts.totalBytes ? joinParts(cache, key, parts) : null;
};

const versionOf = ({ headers }: Response): string => headers.get("etag") ?? "";

/** False when the server ignored the range, or when the file changed since the first part. */
const isContinuation = (response: Response, { bytes, totalBytes, version }: StoredParts): boolean =>
  response.status === 206 &&
  bytes + sizeOf(response) === totalBytes &&
  (!version || !versionOf(response) || version === versionOf(response));

const requestFrom = (key: string, firstByte: number, init?: RequestInit): Promise<Response> => {
  const headers = new Headers(init?.headers);
  if (firstByte > 0) headers.set("range", `bytes=${firstByte}-`);
  return fetchFromHub(key, { ...init, headers });
};

interface PartsTarget {
  readonly cache: Cache;
  readonly key: string;
  readonly counter: ByteCounter;
}

/** Adds the body after the stored parts. What arrived before a break stays for the next attempt. */
const appendBody = async (
  { cache, key, counter }: PartsTarget,
  body: ReadableStream<Uint8Array>,
  before: StoredParts,
): Promise<StoredParts> => {
  let stored = before;
  let chunks: Uint8Array<ArrayBuffer>[] = [];
  let waiting = 0;
  const store = async (): Promise<void> => {
    if (waiting === 0) return;
    const headers = {
      "content-length": String(waiting),
      [TOTAL_HEADER]: String(stored.totalBytes),
      [VERSION_HEADER]: stored.version,
    };
    await cache.put(partKey(key, stored.count), new Response(new Blob(chunks), { headers }));
    stored = { ...stored, count: stored.count + 1, bytes: stored.bytes + waiting };
    chunks = [];
    waiting = 0;
  };
  const reader = receiveBody(body, {
    onBytes: (bytes) => counter.receive(key, bytes),
  }).getReader();
  try {
    for (let next = await reader.read(); !next.done; next = await reader.read()) {
      chunks.push(next.value as Uint8Array<ArrayBuffer>);
      waiting += next.value.byteLength;
      if (waiting >= PART_BYTES) await store();
    }
  } catch (error) {
    if (error instanceof ConnectionError) await store();
    throw error;
  }
  await store();
  return stored;
};

/** Downloads one file. A large one continues after the parts that are already on the device. */
export const downloadFile = async (
  { cache, key, counter }: PartsTarget,
  init?: RequestInit,
): Promise<Response> => {
  let parts = await readParts(cache, key);
  let response = await requestFrom(key, parts.bytes, init);
  if (parts.count > 0 && !isContinuation(response, parts)) {
    await response.body?.cancel();
    await removeParts(cache, key, parts);
    parts = NO_PARTS;
    response = await requestFrom(key, 0, init);
  }
  if (!response.ok || !response.body) return response;
  const size = exactSizeOf(response);
  if (parts.count === 0 && (size === null || size <= PART_BYTES))
    return storeFile(cache, key, { response, counter });

  if (parts.count === 0)
    parts = { ...NO_PARTS, totalBytes: size ?? 0, version: versionOf(response) };
  counter.countStored(key, parts.bytes);
  const stored = await appendBody({ cache, key, counter }, response.body, parts);
  counter.finish();
  if (stored.bytes !== stored.totalBytes) throw new ConnectionError("Failas atsiųstas ne visas.");
  return joinParts(cache, key, stored);
};
