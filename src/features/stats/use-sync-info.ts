import { syncStateToRelaySyncStates } from "@evolu/common/local-first";
import { useMemo, useSyncExternalStore } from "react";
import { run, useEvolu, useOwnerSyncStatus } from "@/db/evolu";

const { syncState } = run.deps;

export const SYNC_LABELS = {
  NoRelays: "Tik šiame įrenginyje",
  Syncing: "Sinchronizuojama",
  Synced: "Sinchronizuota",
  Disconnected: "Neprisijungta",
  Error: "Sinchronizavimo klaida",
} as const;
export type SyncType = keyof typeof SYNC_LABELS;

export const useSyncType = (): SyncType => useOwnerSyncStatus(syncState).type;

/** The time of the last complete sync with any relay, in milliseconds. */
export const useLastSyncedAt = (): number | null => {
  const { appOwner, name } = useEvolu();
  const state = useSyncExternalStore(syncState.subscribe, syncState.get);
  return useMemo(() => {
    const times = syncStateToRelaySyncStates(state, name, appOwner.id).flatMap(
      ({ route: { completeAt } }) => (completeAt === null ? [] : [completeAt]),
    );
    return times.length > 0 ? Math.max(...times) : null;
  }, [state, name, appOwner.id]);
};
