import { z } from "zod";
import type { Conflict } from "@/db/rows";

/** What a resolution changed besides the conflict itself. */
const resolutionSchema = z.discriminatedUnion("kind", [
  z.object({
    kind: z.literal("decision-replaced"),
    questionId: z.string(),
    before: z.string(),
    after: z.string(),
  }),
  z.object({
    kind: z.literal("definition-replaced"),
    termId: z.string(),
    before: z.string(),
    after: z.string(),
  }),
  z.object({
    kind: z.literal("question-added"),
    questionId: z.string(),
    /** The decision that the question got at once, or null when it waits for an answer. */
    decision: z.string().nullable(),
    /** The decisions that took the answer of the question. Older rows do not have them. */
    replaced: z
      .array(z.object({ questionId: z.string(), before: z.string(), after: z.string() }))
      .default([]),
  }),
]);
export type Resolution = z.infer<typeof resolutionSchema>;
export type AddedQuestion = Extract<Resolution, { kind: "question-added" }>;
export type ReplacedDecision = AddedQuestion["replaced"][number];

/** Null for a dismissed conflict, and for one that an older version of the app resolved. */
export const parseResolution = ({
  resolutionJson,
}: Pick<Conflict, "resolutionJson">): Resolution | null => {
  if (!resolutionJson) return null;
  try {
    return resolutionSchema.safeParse(JSON.parse(resolutionJson)).data ?? null;
  } catch {
    return null;
  }
};
