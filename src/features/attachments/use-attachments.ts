import { useQuery } from "@tanstack/react-query";
import { useCallback } from "react";
import { toast } from "sonner";
import { run, useEvolu, useOwnerSyncStatus } from "@/db/evolu";
import { useChunkCounts } from "@/db/queries";
import type { Attachment } from "@/db/rows";
import { queryClient } from "@/lib/api";
import { toastWithUndo } from "@/lib/undo";
import { prepareFile } from "./attach-dialog";
import {
  addAttachment,
  contentIdOf,
  loadAttachmentBlob,
  removeAttachment,
  type AttachmentOwner,
} from "./attachment-store";
import { countChunks } from "./chunks";

export const useAttachFiles = (): ((
  files: ReadonlyArray<File>,
  owner: AttachmentOwner,
) => Promise<void>) => {
  const db = useEvolu();
  return useCallback(
    async (files, owner) => {
      for (const file of files) {
        const prepared = await prepareFile(file);
        if (!prepared) continue;
        try {
          await addAttachment(db, prepared, owner);
        } catch (error) {
          toast.error(`Nepavyko pridėti „${file.name}“`, {
            description: error instanceof Error ? error.message : String(error),
          });
        }
      }
    },
    [db],
  );
};

export const useRemoveAttachment = (): ((attachment: Attachment) => Promise<void>) => {
  const db = useEvolu();
  return useCallback(
    async (attachment) => {
      toastWithUndo("Priedas pašalintas", await removeAttachment(db, attachment));
    },
    [db],
  );
};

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
