/** Marks a job that ended because the browser stopped its background work. */
export const INTERRUPTED_NOTE = "interrupted";
/** Marks an automatic job whose inputs changed. A newer job takes its place. */
export const SUPERSEDED_NOTE = "superseded";
/** Marks a failed automatic job that the user closed without a retry. */
export const DISMISSED_NOTE = "dismissed";
export const OFFLINE_NOTE = "offline";

/** Why an automatic job waits, although nothing else runs. */
export const WAIT_LABELS = {
  hidden: "pristabdyta: vietinis modelis nedirba, kol atverta kita kortelė",
  battery: "laukia, kol įkrausite telefoną",
} as const;
export type WaitReason = keyof typeof WAIT_LABELS;

export const waitLabelOf = (note: string | null): string | null =>
  note !== null && Object.hasOwn(WAIT_LABELS, note) ? WAIT_LABELS[note as WaitReason] : null;

const FOUND_PREFIX = "found:";
export const foundNote = (count: number): string => `${FOUND_PREFIX}${count}`;

/** How many results a finished job brought, or null when the job did not say. */
export const foundIn = (note: string | null): number | null =>
  note?.startsWith(FOUND_PREFIX) ? Number(note.slice(FOUND_PREFIX.length)) : null;
