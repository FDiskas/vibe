import type { Db } from "@/db/evolu";
import { loadIdeaRows } from "@/db/queries";
import type { VerificationItem } from "@/db/rows";
import type { IdeaId, VerificationItemId } from "@/db/schema";
import { lastPosition, positionBetween, toFlag } from "@/db/values";
import { planFindingsImport, type Finding } from "./findings";

type ItemContent = Pick<VerificationItem, "title" | "detailMarkdown" | "fixPromptMarkdown">;

const toContent = ({ title, detail, fixPrompt }: Finding): ItemContent => ({
  title,
  detailMarkdown: detail,
  fixPromptMarkdown: fixPrompt,
});

export const addVerificationItem = async (
  db: Db,
  ideaId: IdeaId,
  content: ItemContent,
): Promise<VerificationItemId> => {
  const items = await loadIdeaRows(db, "verificationItem", ideaId);
  return db.insert("verificationItem", {
    ideaId,
    ...content,
    status: "waiting",
    position: lastPosition(items),
  }).id;
};

export const updateVerificationItem = (
  db: Db,
  id: VerificationItemId,
  changes: Partial<ItemContent & Pick<VerificationItem, "status">>,
): void => {
  db.update("verificationItem", { id, ...changes });
};

export const setVerificationItemDeleted = (
  db: Db,
  id: VerificationItemId,
  isDeleted: boolean,
): void => {
  db.update("verificationItem", { id, isDeleted: toFlag(isDeleted) });
};

export interface ImportResult {
  readonly added: number;
  readonly updated: number;
}

export const importFindings = async (
  db: Db,
  ideaId: IdeaId,
  findings: ReadonlyArray<Finding>,
): Promise<ImportResult> => {
  const items = await loadIdeaRows(db, "verificationItem", ideaId);
  const plan = planFindingsImport(items, findings);
  let position = lastPosition(items);
  for (const finding of plan.added) {
    db.insert("verificationItem", {
      ideaId,
      ...toContent(finding),
      status: finding.isDone ? "done" : "waiting",
      position,
    });
    position = positionBetween(position, null);
  }
  for (const { id, status, finding } of plan.updated) {
    updateVerificationItem(db, id, { ...toContent(finding), status });
  }
  return { added: plan.added.length, updated: plan.updated.length };
};
