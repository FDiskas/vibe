import { useQuery } from "@tanstack/react-query";
import { run, useEvolu, useOwnerSyncStatus } from "@/db/evolu";
import { useChunkCounts } from "@/db/queries";
import type { Attachment } from "@/db/rows";
import { queryClient } from "@/lib/api";
import { contentIdOf, loadAttachmentBlob } from "./attachment-store";
import { countChunks } from "./chunks";

export type AttachmentState = "downloading" | "uploading" | "offline" | "synced" | "local";

export const ATTACHMENT_STATE_LABELS: Record<AttachmentState, string> = {
  downloading: "Atsiunčiama iš kito įrenginio",
  uploading: "Sinchronizuojama",
  offline: "Išsaugota čia, laukia ryšio",
  synced: "Sinchronizuota",
  local: "Saugoma tik šiame įrenginyje",
};

const STATE_BY_SYNC = {
  NoRelays: "local",
  Syncing: "uploading",
  Synced: "synced",
  Disconnected: "offline",
  Error: "offline",
} as const;

export const useAttachmentState = (attachment: Attachment): AttachmentState => {
  const chunkCounts = useChunkCounts();
  const sync = useOwnerSyncStatus(run.deps.syncState);
  const stored = chunkCounts.get(contentIdOf(attachment.sha256)) ?? 0;
  if (stored < countChunks(attachment.byteSize)) return "downloading";
  return STATE_BY_SYNC[sync.type];
};

const URL_QUERY = "attachment-url";

queryClient.getQueryCache().subscribe(({ type, query }) => {
  const isUnused = type === "removed" && query.queryKey[0] === URL_QUERY;
  if (isUnused && typeof query.state.data === "string") URL.revokeObjectURL(query.state.data);
});

/** Shows a picked file straight from this device, before it is in the database. */
export const usePickedFileUrl = (file: File, sha256: string): string | null => {
  const { data } = useQuery({
    queryKey: [URL_QUERY, "picked", sha256],
    queryFn: () => URL.createObjectURL(file),
    networkMode: "always",
    staleTime: Number.POSITIVE_INFINITY,
  });
  return data ?? null;
};

/** Loads the content once its chunks are here. Equal files share one address. */
export const useAttachmentUrl = (
  attachment: Attachment,
): { readonly url: string | null; readonly error: Error | null } => {
  const db = useEvolu();
  const isStored = useAttachmentState(attachment) !== "downloading";
  const { data, error } = useQuery({
    queryKey: [URL_QUERY, db.appOwner.id, attachment.sha256],
    queryFn: async () => {
      const blob = await loadAttachmentBlob(db, attachment);
      return blob && URL.createObjectURL(blob);
    },
    enabled: isStored,
    networkMode: "always",
    staleTime: Number.POSITIVE_INFINITY,
  });
  return { url: data ?? null, error };
};
