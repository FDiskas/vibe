import { useMemo } from "react";
import { z } from "zod";
import { LOCAL_KEYS } from "@/lib/local-keys";
import { readLocal, useLocalValue, writeLocal } from "@/lib/local-store";

const noteSchema = z.object({
  reason: z.enum(["closed", "cancelled", "interrupted", "failed"]),
  /** What happened, in plain words. */
  message: z.string(),
  /** The installed model that took over, so a later success can give the place back. */
  replacedBy: z.string().nullable(),
});
const notesSchema = z.record(z.string(), noteSchema);

/**
 * Why the last download of a model stopped. It outlives a reload, like the stored bytes. A download
 * starts with the reason "closed", because a tab that closes cannot write anything any more.
 */
export type DownloadNote = z.infer<typeof noteSchema>;
export const CLOSED_APP = "Atsisiuntimas nutrūko, kai programėlė buvo uždaryta.";

type DownloadNotes = Readonly<Record<string, DownloadNote>>;

const parseNotes = (text: string | null): DownloadNotes => {
  try {
    return notesSchema.parse(JSON.parse(text ?? "{}"));
  } catch {
    return {};
  }
};

const readNotes = (): DownloadNotes => parseNotes(readLocal(LOCAL_KEYS.downloadNotes));

export const readNote = (id: string): DownloadNote | null => readNotes()[id] ?? null;

export const forgetNote = (id: string): void => {
  const { [id]: note, ...others } = readNotes();
  if (note) writeLocal(LOCAL_KEYS.downloadNotes, JSON.stringify(others));
};

export const writeNote = (id: string, note: DownloadNote): void =>
  writeLocal(LOCAL_KEYS.downloadNotes, JSON.stringify({ ...readNotes(), [id]: note }));

export const useDownloadNotes = (): DownloadNotes => {
  const stored = useLocalValue(LOCAL_KEYS.downloadNotes);
  return useMemo(() => parseNotes(stored), [stored]);
};
