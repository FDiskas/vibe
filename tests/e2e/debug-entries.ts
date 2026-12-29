import type { Page } from "playwright";
import type { DebugEntry } from "@/features/debug-log/entry";

/** Reads the debug log of the only account in this browser, newest entry first. */
export const readDebugEntries = (page: Page): Promise<DebugEntry[]> =>
  page.evaluate(
    () =>
      new Promise((resolve, reject) => {
        const open = indexedDB.open("vibe-ai-debug", 1);
        open.onupgradeneeded = () => open.result.createObjectStore("logs");
        open.addEventListener("error", () => reject(open.error));
        open.onsuccess = () => {
          const read = open.result.transaction("logs").objectStore("logs").getAll();
          read.onsuccess = () => {
            open.result.close();
            resolve(read.result.flat());
          };
        };
      }),
  );
