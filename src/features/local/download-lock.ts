/** Two downloads at once would both be slow, so all tabs of this browser share one turn. */
const DOWNLOAD_LOCK = "vibe-model-download";
const lockOf = (id: string): string => `${DOWNLOAD_LOCK}:${id}`;

/** Waits for the turn of a model. Two tabs never write the files of the same model. */
export const withDownloadTurn = <Result>(
  id: string,
  signal: AbortSignal,
  work: () => Promise<Result>,
): Promise<Result> =>
  navigator.locks.request(lockOf(id), { signal }, () =>
    navigator.locks.request(DOWNLOAD_LOCK, { signal }, work),
  );

/** Does the work unless a tab downloads this model now. False when it did nothing. */
export const unlessDownloading = (id: string, work: () => Promise<void>): Promise<boolean> =>
  navigator.locks.request(lockOf(id), { ifAvailable: true }, async (lock) => {
    if (lock) await work();
    return lock !== null;
  });

export const isDownloadingSomewhere = async (id: string): Promise<boolean> => {
  const { held = [] } = await navigator.locks.query();
  return held.some(({ name }) => name === lockOf(id));
};
