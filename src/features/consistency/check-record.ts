import { z } from "zod";
import type { JobLog } from "@/db/rows";
import { CONFLICT_SIDES } from "@/shared/statuses";

const findingSchema = z.object({
  statementA: z.string(),
  statementB: z.string(),
  sourceA: z.string(),
  sourceB: z.string(),
  /** The model was not sure, so the user only verifies it. */
  isUncertain: z.boolean(),
  /** What both statements are about. A record of an earlier version does not have the advice. */
  topic: z.string().nullish(),
  recommendedSide: z.enum(CONFLICT_SIDES).nullish(),
  recommendedReason: z.string().nullish(),
});
export type Finding = z.infer<typeof findingSchema>;

const contradictionsSchema = z.object({
  check: z.literal("contradictions"),
  /** The version of the prompt and of the filters. Other rules can find something else. */
  rules: z.number(),
  version: z.string(),
  /** All that the check found, also the pairs that the user settled. */
  findings: z.array(findingSchema),
  /** How many of them the app left out, because the user settled them before. */
  excluded: z.number(),
  /** How many wait for the user as questions to verify. */
  toVerify: z.number(),
  /** An earlier check of the same decisions answered, so no model ran. */
  isRepeated: z.boolean(),
  /** The model gave another answer for the same decisions, and the earlier one stays. */
  isUnstable: z.boolean(),
});
export type ContradictionsRecord = z.infer<typeof contradictionsSchema>;

const differenceSchema = z.object({
  /** The text of the decision. */
  decision: z.string(),
  /** Null when the description does not hold the decision at all. */
  description: z.string().nullable(),
  note: z.string(),
});
export type WordingDifference = z.infer<typeof differenceSchema>;

const wordingDriftSchema = z.object({
  check: z.literal("wording-drift"),
  version: z.string(),
  /** Tells which text of the description was compared. */
  descriptionKey: z.string(),
  differences: z.array(differenceSchema),
});
export type WordingDriftRecord = z.infer<typeof wordingDriftSchema>;

const recordSchema = z.discriminatedUnion("check", [contradictionsSchema, wordingDriftSchema]);
export type CheckRecord = z.infer<typeof recordSchema>;

/** Null for other jobs, and for a check of an older version of the app. */
export const checkRecordOf = ({
  resultJson,
}: Partial<Pick<JobLog, "resultJson">>): CheckRecord | null => {
  if (!resultJson) return null;
  try {
    return recordSchema.safeParse(JSON.parse(resultJson)).data ?? null;
  } catch {
    return null;
  }
};

/** Increase it when the prompt or the filters change, so that stored results do not answer. */
export const CHECK_RULES = 1;

type FinishedJob = Pick<JobLog, "status" | "queuedAt"> & Partial<Pick<JobLog, "resultJson">>;

const contradictionRecords = (jobs: ReadonlyArray<FinishedJob>): ContradictionsRecord[] =>
  jobs
    .filter(({ status }) => status === "done")
    .toSorted((a, b) => a.queuedAt.localeCompare(b.queuedAt))
    .flatMap((job) => {
      const record = checkRecordOf(job);
      return record?.check === "contradictions" && record.rules === CHECK_RULES ? [record] : [];
    });

/** The first check of these decisions. Each later one repeats its result. */
export const findCheckOf = (
  jobs: ReadonlyArray<FinishedJob>,
  version: string,
): ContradictionsRecord | null =>
  contradictionRecords(jobs).find((record) => record.version === version) ?? null;

export const lastCheck = (jobs: ReadonlyArray<FinishedJob>): ContradictionsRecord | null =>
  contradictionRecords(jobs).at(-1) ?? null;
