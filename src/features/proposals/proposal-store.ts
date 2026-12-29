import { createIdFromString } from "@evolu/common";
import type { Db } from "@/db/evolu";
import { loadIdeaRows } from "@/db/queries";
import type { Idea, Proposal, Question } from "@/db/rows";
import type { IdeaId } from "@/db/schema";
import { toFlag } from "@/db/values";
import { resolvedQuestions } from "@/features/ai/idea-context";
import { updateDescription } from "@/features/board/idea-store";
import { normalizeText } from "@/lib/text";
import type { ProposalKind } from "@/shared/statuses";

/** Changes when any decision changes, so the app knows when a new proposal is due. */
export const decisionsKeyOf = (
  questions: ReadonlyArray<
    Pick<Question, "id" | "title" | "bodyMarkdown" | "status" | "decisionMarkdown">
  >,
): string =>
  createIdFromString(
    resolvedQuestions(questions)
      .map(({ id, decisionMarkdown }) => `${id}=${decisionMarkdown}`)
      .toSorted()
      .join("\n"),
  );

/** True when the user accepted a precise description made from the current decisions. */
export const isPreciseConfirmed = (
  proposals: ReadonlyArray<Pick<Proposal, "kind" | "status" | "decisionsKey">>,
  questions: Parameters<typeof decisionsKeyOf>[0],
): boolean => {
  const currentKey = decisionsKeyOf(questions);
  return proposals.some(
    ({ kind, status, decisionsKey }) =>
      kind === "precise" && status === "accepted" && decisionsKey === currentKey,
  );
};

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

export const acceptProposal = (
  db: Db,
  idea: Idea,
  { proposal, bodyMarkdown }: { readonly proposal: Proposal; readonly bodyMarkdown: string },
): void => {
  db.update("proposal", { id: proposal.id, status: "accepted", bodyMarkdown });
  if (proposal.kind === "export") {
    db.update("idea", {
      id: idea.id,
      acceptedPromptMarkdown: bodyMarkdown,
      acceptedPromptStale: toFlag(false),
    });
  } else updateDescription(db, idea, bodyMarkdown);
};

export const rejectProposal = (db: Db, { id }: Proposal): void => {
  db.update("proposal", { id, status: "rejected" });
};
