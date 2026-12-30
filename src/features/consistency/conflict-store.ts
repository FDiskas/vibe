import type { Db } from "@/db/evolu";
import { loadIdeaRows } from "@/db/queries";
import type { ConflictId, IdeaId } from "@/db/schema";
import { toFlag } from "@/db/values";
import type { ContradictionsRecord } from "./check-record";
import { withoutSettled } from "./conflict-identity";
import { hasUnknownSource, planConflicts } from "./conflict-plan";
import type { Resolution } from "./resolution";

/** The user says that both statements hold. The pair never comes back for this idea. */
export const dismissConflict = (db: Db, id: ConflictId): void => {
  db.update("conflict", { id, status: "dismissed", resolutionJson: null });
};

export const reopenConflict = (db: Db, id: ConflictId): void => {
  db.update("conflict", { id, status: "open", resolutionJson: null });
};

/** Keeps what the resolution changed, so that the user can take it back. */
export const settleConflict = (
  db: Db,
  id: ConflictId,
  {
    status,
    resolution,
  }: {
    readonly status: "resolved" | "turned-into-question";
    readonly resolution: Resolution;
  },
): void => {
  db.update("conflict", { id, status, resolutionJson: JSON.stringify(resolution) });
};

interface AppliedCheck {
  /** The contradictions that wait for the user. */
  readonly open: ContradictionsRecord["findings"];
  readonly excluded: number;
  readonly toVerify: number;
}

/** Applies a check. Equal findings change nothing, so an earlier result can be applied again. */
export const applyFindings = async (
  db: Db,
  ideaId: IdeaId,
  findings: ContradictionsRecord["findings"],
): Promise<AppliedCheck> => {
  // The user can settle a conflict while the model works, so the rows are read only now.
  const stored = await loadIdeaRows(db, "conflict", ideaId);
  const { added, solvedIds, confirmedIds } = planConflicts(stored, findings);
  for (const { isUncertain, topic, recommendedSide, recommendedReason, ...conflict } of added)
    db.insert("conflict", {
      ideaId,
      status: "open",
      ...conflict,
      isUncertain: toFlag(isUncertain),
      topic: topic ?? null,
      recommendedSide: recommendedSide ?? null,
      recommendedReason: recommendedReason ?? null,
    });
  for (const id of solvedIds) db.update("conflict", { id, isDeleted: toFlag(true) });
  for (const id of confirmedIds) db.update("conflict", { id, isUncertain: toFlag(false) });

  const waiting = withoutSettled(findings, stored);
  const open = waiting.filter((finding) => !finding.isUncertain && !hasUnknownSource(finding));
  return {
    open,
    excluded: findings.length - waiting.length,
    toVerify: waiting.length - open.length,
  };
};
