const START_TIMEOUT_MS = 20_000;
const REQUEST_TIMEOUT_MS = 1000;
const PAUSE_MS = 100;

/** Waits until the server behind the address says that it is healthy. */
export const waitUntilReady = async (url: string): Promise<void> => {
  const deadline = Date.now() + START_TIMEOUT_MS;
  while (Date.now() < deadline) {
    const isReady = await fetch(`${url}/health`, {
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    }).then(
      ({ ok }) => ok,
      () => false,
    );
    if (isReady) return;
    await Bun.sleep(PAUSE_MS);
  }
  throw new Error(`${url} did not start`);
};
