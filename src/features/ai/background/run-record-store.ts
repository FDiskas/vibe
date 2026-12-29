import type { RunRecord, RunRecordStore } from "./ai-worker";

export const RUN_RECORD_CACHE = "ai-runs";
const DAY_MS = 24 * 60 * 60 * 1000;
/** An answer waits this long for its account to be opened again. */
const RECORD_TTL_MS = 7 * DAY_MS;

const urlOf = (jobId: string): string => `/${RUN_RECORD_CACHE}/${encodeURIComponent(jobId)}`;

/** The Cache API is open to pages and to the service worker, and needs no schema. */
export const runRecordStore: RunRecordStore = {
  read: async (jobId) => {
    const response = await caches.match(urlOf(jobId), { cacheName: RUN_RECORD_CACHE });
    return response ? ((await response.json()) as RunRecord) : null;
  },
  write: async (jobId, record) => {
    const cache = await caches.open(RUN_RECORD_CACHE);
    await cache.put(urlOf(jobId), Response.json(record));
  },
  remove: async (jobId) => {
    if (!(await caches.has(RUN_RECORD_CACHE))) return;
    const cache = await caches.open(RUN_RECORD_CACHE);
    await cache.delete(urlOf(jobId));
  },
};

/** Removes answers that no page collected, for example those of a removed account. */
export const removeExpiredRecords = async (): Promise<void> => {
  if (!(await caches.has(RUN_RECORD_CACHE))) return;
  const cache = await caches.open(RUN_RECORD_CACHE);
  for (const request of await cache.keys()) {
    const response = await cache.match(request);
    const record = (await response?.json()) as RunRecord | undefined;
    if (record && Date.now() - record.savedAt > RECORD_TTL_MS) await cache.delete(request);
  }
};
