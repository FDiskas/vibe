import { z } from "zod";
import type { VerificationItem } from "@/db/rows";
import type { VerificationItemId } from "@/db/schema";
import { extractJson } from "@/features/ai/extract-json";
import { normalizeText } from "@/lib/text";
import type { VerificationStatus } from "@/shared/statuses";

const findingSchema = z.object({
  title: z.string().trim().min(1),
  detail: z.string().default(""),
  fixPrompt: z.string().default(""),
});
export type Finding = z.infer<typeof findingSchema>;

const findingsSchema = z.union([
  z.object({ findings: z.array(findingSchema) }).transform(({ findings }) => findings),
  z.array(findingSchema),
]);

/** The format that the testing prompt documents. */
export const FINDINGS_EXAMPLE = JSON.stringify(
  {
    findings: [
      {
        title: "Short problem name",
        detail: "What happens, where, and which decision it breaks",
        fixPrompt: "A self-contained instruction that fixes this problem",
      },
    ],
  },
  null,
  2,
);

export type ParsedFindings =
  { readonly findings: ReadonlyArray<Finding> } | { readonly problem: string };

export const parseFindings = (text: string): ParsedFindings => {
  const json = extractJson(text);
  if (json === undefined) return { problem: "Tekste nėra galiojančio JSON." };
  const parsed = findingsSchema.safeParse(json);
  return parsed.success
    ? { findings: parsed.data }
    : {
        problem:
          "JSON neatitinka formato: laukiama „findings“ sąrašo su „title“, „detail“ ir „fixPrompt“.",
      };
};

type StoredItem = Pick<VerificationItem, "id" | "title" | "status">;

export interface FindingsPlan {
  readonly added: Finding[];
  readonly updated: Array<{
    readonly id: VerificationItemId;
    readonly status: VerificationStatus;
    readonly finding: Finding;
  }>;
}

/**
 * Matches findings to items by title. A problem that was done and is reported
 * again waits again. A rejected item stays rejected, because the user decided so.
 */
export const planFindingsImport = (
  items: ReadonlyArray<StoredItem>,
  findings: ReadonlyArray<Finding>,
): FindingsPlan => {
  const unique = new Map(findings.map((finding) => [normalizeText(finding.title), finding]));
  const byTitle = new Map(items.map((item) => [normalizeText(item.title), item]));
  const plan: FindingsPlan = { added: [], updated: [] };
  for (const [key, finding] of unique) {
    const item = byTitle.get(key);
    if (!item) plan.added.push(finding);
    else {
      const status = item.status === "rejected" ? "rejected" : "waiting";
      plan.updated.push({ id: item.id, status, finding });
    }
  }
  return plan;
};
