import type { TransferProgress } from "./worker-messages";

const WINDOW_MS = 10_000;
const MIN_SPAN_MS = 1500;
const MS_PER_SECOND = 1000;

interface Sample {
  readonly at: number;
  readonly received: number;
}

export interface TransferReading {
  readonly loadedBytes: number;
  /** Null until there is enough to measure, and again when no bytes arrive. */
  readonly bytesPerSecond: number | null;
}

/** Measures one download over the last seconds, so the shown speed does not jump. */
export const createTransferMeter = (storedBytes: number, clock: () => number = Date.now) => {
  let loadedBytes = storedBytes;
  let samples: Sample[] = [];
  return {
    record: ({ loaded, received }: TransferProgress): void => {
      // A new attempt counts the stored files again from zero, but they did not go away.
      loadedBytes = Math.max(loadedBytes, loaded);
      samples.push({ at: clock(), received });
    },
    /** The next attempt counts its received bytes from zero. */
    restart: (): void => {
      samples = [];
    },
    read: (): TransferReading => {
      const now = clock();
      samples = samples.filter(({ at }) => now - at <= WINDOW_MS);
      const [first] = samples;
      const received = (samples.at(-1)?.received ?? 0) - (first?.received ?? 0);
      const span = first ? now - first.at : 0;
      const isMeasured = span >= MIN_SPAN_MS && received > 0;
      return {
        loadedBytes,
        bytesPerSecond: isMeasured ? (received / span) * MS_PER_SECOND : null,
      };
    },
  };
};
