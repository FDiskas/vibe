import type { Conflict, Proposal } from "@/db/rows";
import type { DecidedQuestion } from "@/features/ai/idea-context";
import { decisionSetVersion } from "@/features/consistency/decision-set";
import { openConflicts } from "@/features/consistency/open-conflicts";

type PreciseProposal = Pick<Proposal, "kind" | "status" | "decisionsKey">;

/** True when the user accepted a precise description made from the current decisions. */
export const isPreciseConfirmed = (
  proposals: ReadonlyArray<PreciseProposal>,
  questions: ReadonlyArray<DecidedQuestion>,
): boolean => {
  const version = decisionSetVersion(questions);
  return proposals.some(
    ({ kind, status, decisionsKey }) =>
      kind === "precise" && status === "accepted" && decisionsKey === version,
  );
};

interface DescriptionInput {
  readonly questions: ReadonlyArray<DecidedQuestion>;
  readonly proposals: ReadonlyArray<PreciseProposal>;
  readonly conflicts: ReadonlyArray<
    Pick<Conflict, "status" | "sourceA" | "sourceB" | "isUncertain">
  >;
}

/** Exactly one of them holds, so the screen never says "confirmed" next to "contradicts". */
export type DescriptionState = "conflicting" | "confirmed" | "outdated" | "unprepared";

/** The decisions alone decide it: first whether they agree, then whether the text follows them. */
export const descriptionStateOf = ({
  questions,
  proposals,
  conflicts,
}: DescriptionInput): DescriptionState => {
  if (openConflicts(conflicts, questions).length > 0) return "conflicting";
  if (isPreciseConfirmed(proposals, questions)) return "confirmed";
  const wasConfirmed = proposals.some(
    ({ kind, status }) => kind === "precise" && status === "accepted",
  );
  return wasConfirmed ? "outdated" : "unprepared";
};
