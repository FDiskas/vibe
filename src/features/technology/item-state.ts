import type { Question, TechnologyItem } from "@/db/rows";
import { comparePositions } from "@/db/values";
import { TECHNOLOGY_AREAS } from "@/shared/statuses";

export type ItemState = "pending" | "accepted" | "discussed" | "cancelled" | "rejected";

export interface ItemView {
  readonly item: TechnologyItem;
  readonly state: ItemState;
  /** The current text. The user can change an accepted decision in its question. */
  readonly choice: string;
  readonly reason: string;
}

const STATE_OF_QUESTION = {
  open: "discussed",
  resolved: "accepted",
  cancelled: "cancelled",
  suggested: "discussed",
} as const satisfies Record<Question["status"], ItemState>;

type LinkedQuestion = Pick<Question, "id" | "status" | "decisionMarkdown" | "adrReason">;

const compareItems = (a: TechnologyItem, b: TechnologyItem): number =>
  TECHNOLOGY_AREAS.indexOf(a.area) - TECHNOLOGY_AREAS.indexOf(b.area) || comparePositions(a, b);

/** After an answer the question holds the truth, so the item only shows it. */
export const toItemViews = (
  items: ReadonlyArray<TechnologyItem>,
  questions: ReadonlyArray<LinkedQuestion>,
): ItemView[] =>
  items.toSorted(compareItems).flatMap((item): ItemView[] => {
    const { status, questionId, choice, reason } = item;
    if (status === "replaced") return [];
    if (status !== "linked") return [{ item, state: status, choice, reason }];
    const question = questions.find(({ id }) => id === questionId);
    // The question can still be on its way from another device.
    if (!question) return [];
    return [
      {
        item,
        state: STATE_OF_QUESTION[question.status],
        choice: question.decisionMarkdown ?? choice,
        reason: question.adrReason ?? reason,
      },
    ];
  });

export const countPending = (items: ReadonlyArray<Pick<TechnologyItem, "status">>): number =>
  items.filter(({ status }) => status === "pending").length;
