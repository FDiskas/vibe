import type { Idea } from "@/db/rows";
import { comparePositions } from "@/db/values";
import { IDEA_STATUSES } from "@/shared/statuses";
import type { CardSummary } from "./card-summary";

type OrderedIdea = Pick<Idea, "id" | "position" | "status">;
type SummaryOf<I extends OrderedIdea> = (id: I["id"]) => Pick<CardSummary, "next">;

const waitsForUser = <I extends OrderedIdea>({ id }: I, summaryOf: SummaryOf<I>): boolean =>
  summaryOf(id).next.turn === "user";

/** Cards that wait for the user stand first. Inside both groups the user's own order holds. */
export const orderCards = <I extends OrderedIdea>(
  ideas: ReadonlyArray<I>,
  summaryOf: SummaryOf<I>,
): I[] =>
  ideas.toSorted(
    (a, b) =>
      Number(waitsForUser(b, summaryOf)) - Number(waitsForUser(a, summaryOf)) ||
      comparePositions(a, b),
  );

/** The ideas that wait for the user. The one that is closest to its end comes first. */
export const waitingIdeas = <I extends OrderedIdea>(
  ideas: ReadonlyArray<I>,
  summaryOf: SummaryOf<I>,
): I[] =>
  orderCards(
    ideas.filter((idea) => waitsForUser(idea, summaryOf)),
    summaryOf,
  ).toSorted((a, b) => IDEA_STATUSES.indexOf(b.status) - IDEA_STATUSES.indexOf(a.status));
