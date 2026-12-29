/** Joins repeated requests for the same work into one run after a quiet time. */
export interface Scheduler {
  /** A new request for the same key replaces the waiting one. */
  schedule(key: string, delayMs: number, run: () => Promise<void>): void;
  isScheduled(key: string): boolean;
  clear(): void;
}

export const createScheduler = (onError: (error: unknown) => void): Scheduler => {
  const timers = new Map<string, ReturnType<typeof setTimeout>>();
  return {
    schedule: (key, delayMs, run) => {
      clearTimeout(timers.get(key));
      const timer = setTimeout(() => {
        timers.delete(key);
        run().catch(onError);
      }, delayMs);
      timers.set(key, timer);
    },
    isScheduled: (key) => timers.has(key),
    clear: () => {
      for (const timer of timers.values()) clearTimeout(timer);
      timers.clear();
    },
  };
};
