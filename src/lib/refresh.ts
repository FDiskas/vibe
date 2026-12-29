export const HOUR_MS = 60 * 60 * 1000;
export const DAY_MS = 24 * HOUR_MS;

/** A copy lives for a day. After a failed refresh the next attempt waits an hour. */
export const msUntilRefresh = (savedAt: number, now: number): number =>
  Math.max(HOUR_MS, savedAt + DAY_MS - now);
