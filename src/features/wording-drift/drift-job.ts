import { z } from "zod";
import { loadIdeaRows } from "@/db/queries";
import { LENGTHS } from "@/features/ai/answer-lengths";
import { loadIdea } from "@/features/board/idea-store";
import type { WordingDriftRecord } from "@/features/consistency/check-record";
import { sourceLabel } from "@/features/consistency/consistency-answer";
import { buildDecisionSet, type DecisionSet } from "@/features/consistency/decision-set";
import type { JobHandler } from "@/features/jobs/job-runner";
import { isPreciseConfirmed } from "@/features/proposals/description-state";
import { descriptionKeyOf, DRIFT_NEEDS_CONFIRMED } from "./latest-drift";

const instructions = `The product description was written from exactly the listed decisions. Compare its wording with them. List each place where the description changes the meaning of a decision, drops one of its conditions or leaves it out. Another wording with the same meaning is no difference. Do not judge whether the decisions fit each other, and do not call a difference a contradiction. Return an empty list when the wording holds.`;

const driftSchema = z.object({
  differences: z.array(
    z.object({
      label: z.string().describe("The code of the decision, for example Q1"),
      description: z
        .string()
        .nullable()
        .describe(`${LENGTHS.quote} From the description, or null when the decision is missing.`),
      note: z.string().describe(`What the wording changes. ${LENGTHS.listItem}`),
    }),
  ),
});

const toDifferences = (
  { sources, decisions }: DecisionSet,
  { differences }: z.infer<typeof driftSchema>,
): WordingDriftRecord["differences"] =>
  differences.flatMap(({ label, description, note }) => {
    const decision = decisions.get(sources.get(sourceLabel(label)) ?? "");
    return decision ? [{ decision, description, note }] : [];
  });

/** Starts only by hand. It reports wording, and never adds a contradiction. */
export const checkWordingDrift: JobHandler = async ({ db, ideaId, ask }) => {
  const [idea, questions, proposals] = await Promise.all([
    loadIdea(db, ideaId),
    loadIdeaRows(db, "question", ideaId),
    loadIdeaRows(db, "proposal", ideaId),
  ]);
  if (!idea) return;
  // Other decisions than those of the generation would show their own changes as drift.
  if (!isPreciseConfirmed(proposals, questions)) throw new Error(DRIFT_NEEDS_CONFIRMED);
  const set = buildDecisionSet(questions);
  const answer = await ask({
    name: "wording_drift",
    instructions,
    schema: driftSchema,
    context: `## Decisions\n\n${set.text}\n\n## Description\n\n${idea.descriptionMarkdown}`,
  });
  const differences = toDifferences(set, answer);
  const record: WordingDriftRecord = {
    check: "wording-drift",
    version: set.version,
    descriptionKey: descriptionKeyOf(idea),
    differences,
  };
  return { found: differences.length, record };
};
