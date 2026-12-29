import { ConnectionError } from "./connection";
import type { TransferProgress } from "./worker-messages";

const PROGRESS_STEP_BYTES = 512 * 1024;

/** Counts the bytes of all files of one download. A file that is read twice counts one time. */
export const createByteCounter = (onProgress: (progress: TransferProgress) => void) => {
  const counted = new Set<string>();
  let loaded = 0;
  let received = 0;
  let reported = 0;
  const report = (): void => {
    reported = loaded;
    onProgress({ loaded, received });
  };
  return {
    countStored: (key: string, bytes: number): void => {
      if (counted.has(key)) return;
      counted.add(key);
      loaded += bytes;
      report();
    },
    receive: (key: string, bytes: number): void => {
      counted.add(key);
      loaded += bytes;
      received += bytes;
      if (loaded - reported >= PROGRESS_STEP_BYTES) report();
    },
    finish: report,
  };
};

export type ByteCounter = ReturnType<typeof createByteCounter>;

export const sizeOf = ({ headers }: Response): number => Number(headers.get("content-length") ?? 0);

/** The size of the whole body, or null when the server compressed it or does not tell. */
export const exactSizeOf = (response: Response): number | null =>
  response.headers.has("content-encoding") ? null : sizeOf(response) || null;

interface ReceiveEvents {
  readonly onBytes: (bytes: number) => void;
  readonly onBreak?: (error: ConnectionError) => void;
}

/** Passes the bytes on, and names a break of the stream for what it is. */
export const receiveBody = (
  body: ReadableStream<Uint8Array>,
  { onBytes, onBreak }: ReceiveEvents,
): ReadableStream<Uint8Array> => {
  const reader = body.getReader();
  return new ReadableStream<Uint8Array>(
    {
      async pull(controller) {
        const { done, value } = await reader.read().catch((cause: unknown) => {
          const error = new ConnectionError("Ryšys su „Hugging Face“ nutrūko.", { cause });
          onBreak?.(error);
          throw error;
        });
        if (done) return controller.close();
        onBytes(value.byteLength);
        controller.enqueue(value);
      },
      cancel: (reason) => reader.cancel(reason),
    },
    { highWaterMark: 0 },
  );
};

/** Writes a file to the cache while it arrives. Only a complete file gets into the cache. */
export const storeFile = async (
  cache: Cache,
  key: string,
  { response, counter }: { readonly response: Response; readonly counter: ByteCounter },
): Promise<Response> => {
  if (response.status === 206)
    throw new Error("Gauta tik dalis modelio failo. Bandykite dar kartą.");
  if (!response.ok || !response.body) return response;
  let broken: ConnectionError | null = null;
  const stream = receiveBody(response.body, {
    onBytes: (bytes) => counter.receive(key, bytes),
    onBreak: (error) => {
      broken = error;
    },
  });
  const size = exactSizeOf(response);
  const headers = new Headers(size === null ? {} : { "content-length": String(size) });
  await cache.put(key, new Response(stream, { headers })).catch((error: unknown) => {
    // The cache can replace the error of the stream with its own.
    throw broken ?? error;
  });
  counter.finish();
  const stored = await cache.match(key);
  if (!stored) throw new Error("Nepavyko išsaugoti modelio failo.");
  return stored;
};
