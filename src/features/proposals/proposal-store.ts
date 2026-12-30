import type { Db } from "@/db/evolu";
import { loadIdeaRows } from "@/db/queries";
import type { Idea, Proposal } from "@/db/rows";
import type { IdeaId } from "@/db/schema";
import { toFlag } from "@/db/values";
import { announce } from "@/features/automation/events";
import { updateDescription } from "@/features/board/idea-store";
import { normalizeText } from "@/lib/text";
import type { ProposalKind } from "@/shared/statuses";

export const isRejectedBefore = (
  proposals: ReadonlyArray<Pick<Proposal, "kind" | "status" | "bodyMarkdown">>,
  kind: ProposalKind,
  body: string,
): boolean => {
  const wanted = normalizeText(body);
  return proposals.some(
    (proposal) =>
      proposal.kind === kind &&
      proposal.status === "rejected" &&
      normalizeText(proposal.bodyMarkdown) === wanted,
  );
};

export const pendingProposal = (
  proposals: ReadonlyArray<Proposal>,
  kind: ProposalKind,
): Proposal | null =>
  proposals.findLast((proposal) => proposal.kind === kind && proposal.status === "pending") ?? null;

export interface NewProposal {
  readonly kind: ProposalKind;
  readonly bodyMarkdown: string;
  readonly decisionsKey?: string;
}

/** A new proposal replaces the older one that still waits for an answer. */
export const offerProposal = async (
  db: Db,
  ideaId: IdeaId,
  { kind, bodyMarkdown, decisionsKey }: NewProposal,
): Promise<void> => {
  const proposals = await loadIdeaRows(db, "proposal", ideaId);
  if (isRejectedBefore(proposals, kind, bodyMarkdown)) return;
  for (const { id, ...proposal } of proposals) {
    if (proposal.kind === kind && proposal.status === "pending") {
      db.update("proposal", { id, isDeleted: toFlag(true) });
    }
  }
  db.insert("proposal", {
    ideaId,
    kind,
    bodyMarkdown,
    status: "pending",
    decisionsKey: decisionsKey ?? null,
  });
};

interface AcceptedProposal {
  readonly proposal: Proposal;
  readonly bodyMarkdown: string;
  /** The decisions that the user confirms the text for. Left out, those it was made from. */
  readonly decisionsKey?: string | null;
}

export const acceptProposal = (
  db: Db,
  idea: Idea,
  { proposal, bodyMarkdown, decisionsKey = proposal.decisionsKey }: AcceptedProposal,
): void => {
  db.update("proposal", { id: proposal.id, status: "accepted", bodyMarkdown, decisionsKey });
  if (proposal.kind === "export") {
    db.update("idea", {
      id: idea.id,
      acceptedPromptMarkdown: bodyMarkdown,
      acceptedPromptStale: toFlag(false),
    });
  } else updateDescription(db, idea, bodyMarkdown);
  announce({ event: "inputs-changed", ideaId: idea.id });
};

/** The user vouches for this text, so it counts as the description of the current decisions. */
export const confirmDescription = (
  db: Db,
  idea: Idea,
  { bodyMarkdown, decisionsKey }: Required<Pick<NewProposal, "bodyMarkdown" | "decisionsKey">>,
): void => {
  db.insert("proposal", {
    ideaId: idea.id,
    kind: "precise",
    bodyMarkdown,
    status: "accepted",
    decisionsKey,
  });
  updateDescription(db, idea, bodyMarkdown);
  announce({ event: "inputs-changed", ideaId: idea.id });
};

export const rejectProposal = (db: Db, { id }: Proposal): void => {
  db.update("proposal", { id, status: "rejected" });
};
