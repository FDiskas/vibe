import { upgradeEntry, type DebugEntry } from "./entry";

const databaseName = "vibe-ai-debug";
const table = "logs";
const limit = 10;

export function append(entries: DebugEntry[], entry: DebugEntry): DebugEntry[] {
  // A resumed service-worker request can deliver the very same answer again.
  if (entries.some((item) => item.id === entry.id)) return entries;
  return [entry, ...entries].toSorted((a, b) => b.at.localeCompare(a.at)).slice(0, limit);
}

// IndexedDB serializes overlapping write transactions across all tabs.
// One private ring per account, outside Evolu and its backup tables.
function transaction(owner: string, change?: DebugEntry | null): Promise<DebugEntry[]> {
  return new Promise((resolve, reject) => {
    const open = indexedDB.open(databaseName, 1);
    open.onupgradeneeded = () => open.result.createObjectStore(table);
    open.addEventListener("error", () => reject(open.error));
    open.onsuccess = () => {
      const db = open.result;
      const tx = db.transaction(table, change === undefined ? "readonly" : "readwrite");
      db.close();
      const store = tx.objectStore(table);
      let entries: DebugEntry[] = [];
      tx.addEventListener("abort", () => reject(tx.error));
      tx.oncomplete = () => resolve(entries);
      if (change === null) {
        store.delete(owner);
        return;
      }
      const read = store.get(owner);
      read.onsuccess = () => {
        entries = read.result ?? [];
        if (change) {
          entries = append(entries, change);
          store.put(entries, owner);
        }
      };
    };
  });
}
export const readLog = async (owner: string): Promise<DebugEntry[]> =>
  (await transaction(owner)).map(upgradeEntry);

export function watchLog(refresh: () => void) {
  const channel = new BroadcastChannel(databaseName);
  channel.addEventListener("message", refresh);
  return () => channel.close();
}

async function update(owner: string, change: DebugEntry | null) {
  await transaction(owner, change);
  const channel = new BroadcastChannel(databaseName);
  // BroadcastChannel is origin-scoped and carries only an invalidation.
  // oxlint-disable-next-line unicorn/require-post-message-target-origin
  channel.postMessage(null);
  channel.close();
}

export const clearLog = (owner: string) => update(owner, null);
export const record = async (owner: string, entry: DebugEntry) => {
  // A full or disabled storage area must never turn a completed call into a retry.
  await update(owner, entry).catch(() => undefined);
};
