import type { SqliteBoolean } from "@evolu/common";
import {
  isIdeaStatus,
  type IdeaStatus,
  type LegacyIdeaStatus,
  type StoredIdeaStatus,
} from "@/shared/statuses";
import { toFlag } from "./values";

interface IdeaMarks {
  readonly position: string;
  readonly isArchived: SqliteBoolean | null;
  readonly isImplementing: SqliteBoolean | null;
}

/** An idea as the database holds it, perhaps written by an earlier version. */
export interface StoredIdeaState extends IdeaMarks {
  readonly status: StoredIdeaStatus;
  readonly implementationUrl: string | null;
  readonly acceptedPromptMarkdown: string | null;
}

export interface IdeaState extends IdeaMarks {
  readonly status: IdeaStatus;
}

/** Three old columns share one now. A suffix keeps their order and makes equal positions differ. */
const POSITION_SUFFIX: Record<LegacyIdeaStatus, string> = {
  analyzing: "V",
  implementing: "l",
  cancelled: "",
};

/** A cancelled idea did not keep its last status, so its content tells how far it came. */
const statusOfCancelled = ({
  implementationUrl,
  acceptedPromptMarkdown,
}: StoredIdeaState): IdeaStatus =>
  implementationUrl !== null || acceptedPromptMarkdown !== null ? "ready" : "idea";

/**
 * Translates an old status when the row is read and writes nothing. A write at start could
 * replace a newer change from a device that has not synced yet.
 */
export const fromStoredIdea = (stored: StoredIdeaState): IdeaState => {
  const { status, position, isArchived, isImplementing } = stored;
  if (isIdeaStatus(status)) return { status, position, isArchived, isImplementing };
  return {
    status: status === "cancelled" ? statusOfCancelled(stored) : "ready",
    position: position + POSITION_SUFFIX[status],
    isArchived: toFlag(status === "cancelled"),
    isImplementing: status === "implementing" ? toFlag(true) : isImplementing,
  };
};

/** The way back: the status that the version with seven statuses shows for this idea. */
export const toLegacyStatus = ({
  status,
  isArchived,
  isImplementing,
}: Pick<IdeaState, "status" | "isArchived" | "isImplementing">): StoredIdeaStatus => {
  if (isArchived) return "cancelled";
  return status === "ready" && isImplementing ? "implementing" : status;
};

/** Shows that somebody builds the product, on a card that has come that far. */
export const hasImplementationMark = ({
  status,
  isImplementing,
  implementationUrl,
}: Pick<IdeaState, "status" | "isImplementing"> &
  Pick<StoredIdeaState, "implementationUrl">): boolean =>
  (status === "ready" || status === "done") &&
  (isImplementing === null ? implementationUrl !== null : Boolean(isImplementing));
