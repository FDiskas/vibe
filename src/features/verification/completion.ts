import type { VerificationItem } from "@/db/rows";

type CheckedItem = Pick<VerificationItem, "status">;

export const countOpenFindings = (items: ReadonlyArray<CheckedItem>): number =>
  items.filter(({ status }) => status === "waiting").length;

/** Every finding has an answer. Without any finding nobody can tell that somebody looked. */
export const isVerificationComplete = (items: ReadonlyArray<CheckedItem>): boolean =>
  items.length > 0 && countOpenFindings(items) === 0;
