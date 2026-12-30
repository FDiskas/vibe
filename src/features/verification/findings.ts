import { z } from "zod";
import type { VerificationItem } from "@/db/rows";
import type { VerificationItemId } from "@/db/schema";
import { extractJson } from "@/features/ai/extract-json";
import { normalizeText } from "@/lib/text";
import type { VerificationStatus } from "@/shared/statuses";
import { parsePlainFindings } from "./plain-findings";

const findingSchema = z.object({
  title: z.string().trim().min(1),
  detail: z.string().default(""),
  fixPrompt: z.string().default(""),
});
export interface Finding extends z.infer<typeof findingSchema> {
  /** True when the tester already ticked it off. */
  readonly isDone?: boolean;
}

const findingsSchema = z.union([
  z.object({ findings: z.array(findingSchema) }).transform(({ findings }) => findings),
  z.array(findingSchema),
]);

/** The list of an agent that found no problem. Its answer still proves that somebody looked. */
export const NOTHING_FOUND: Finding = {
  title: "Patikrinta, problemų nerasta",
  detail: "",
  fixPrompt: "",
  isDone: true,
};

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

const STARTS_AS_JSON = /^\s*(?:```(?:json)?\s*)?(?:\{|\[\s*[{\]])/;
const WRONG_JSON =
  "Atsakyme nėra punktų su pavadinimais. Paprašykite testuotojo juos surašyti sąrašu, po vieną eilutėje.";

/** Reads the JSON of the testing agent, or the plain list that a person wrote. */
export const parseFindings = (text: string): ParsedFindings => {
  const parsed = findingsSchema.safeParse(extractJson(text));
  if (parsed.success) return { findings: parsed.data };
  if (STARTS_AS_JSON.test(text)) return { problem: WRONG_JSON };
  const findings = parsePlainFindings(text);
  return findings.length > 0
    ? { findings }
    : { problem: "Punktų nerasta. Kiekvieną problemą rašykite atskiroje eilutėje." };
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
      const status = item.status === "rejected" ? "rejected" : finding.isDone ? "done" : "waiting";
      plan.updated.push({ id: item.id, status, finding });
    }
  }
  return plan;
};
