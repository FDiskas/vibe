import { z } from "zod";
import { loadIdeaRows } from "@/db/queries";
import type { QuestionId } from "@/db/schema";
import { loadIdea } from "@/features/board/idea-store";
import type { JobContext, JobHandler } from "@/features/jobs/job-runner";
import { toFlag } from "@/db/values";
import { applyFoundConflicts } from "./conflict-store";
import { buildConsistencyContext, parseSource } from "./consistency-context";
import { changedDecisionIds } from "./consistency-freshness";

const consistencySchema = z.object({
  conflicts: z.array(
    z.object({
      statementA: z.string(),
      labelA: z.string().describe("Label of the source, for example D, Q2 or G1"),
      statementB: z.string(),
      labelB: z.string(),
    }),
  ),
  affectedLabels: z
    .array(z.string())
    .describe("Questions whose decision must be reviewed because of the changed decisions"),
});

const INSTRUCTIONS =
  "Find statements that cannot both be true. Report real contradictions only, not missing details. Copy both statements short and give the label of each source.";

/** Checks the idea once and returns how many contradictions the AI found. */
export const checkConsistency = async (
  { db, ideaId, ask }: Pick<JobContext, "db" | "ideaId" | "ask">,
  changedQuestionIds: ReadonlyArray<string>,
): Promise<number> => {
  const [idea, questions, glossary] = await Promise.all([
    loadIdea(db, ideaId),
    loadIdeaRows(db, "question", ideaId),
    loadIdeaRows(db, "glossaryTerm", ideaId),
  ]);
  if (!idea) return 0;
  const { text, sources } = buildConsistencyContext({
    idea,
    questions,
    glossary,
  });
  const changedLabels = [...sources].flatMap(([label, source]) => {
    const parsed = parseSource(source);
    return parsed.kind === "question" && changedQuestionIds.includes(parsed.id) ? [label] : [];
  });

  const { conflicts, affectedLabels } = await ask({
    name: "consistency_check",
    schema: consistencySchema,
    instructions:
      changedLabels.length > 0
        ? `${INSTRUCTIONS} These decisions changed after the last check: ${changedLabels.map((label) => `[${label}]`).join(", ")}.`
        : `${INSTRUCTIONS} Leave affectedLabels empty.`,
    context: text,
  });

  const found = conflicts.flatMap(({ statementA, labelA, statementB, labelB }) => {
    const sourceA = sources.get(labelA);
    const sourceB = sources.get(labelB);
    return sourceA && sourceB && sourceA !== sourceB
      ? [{ statementA, statementB, sourceA, sourceB }]
      : [];
  });
  await applyFoundConflicts(db, ideaId, found);

  if (changedLabels.length > 0) {
    for (const label of new Set(affectedLabels)) {
      const source = parseSource(sources.get(label) ?? "");
      if (source.kind === "question" && !changedQuestionIds.includes(source.id)) {
        db.update("question", {
          id: source.id as QuestionId,
          needsReview: toFlag(true),
        });
      }
    }
  }
  return found.length;
};

export const consistencyJob: JobHandler = async (context) => {
  const { db, ideaId } = context;
  const [questions, jobs] = await Promise.all([
    loadIdeaRows(db, "question", ideaId),
    loadIdeaRows(db, "jobLog", ideaId),
  ]);
  await checkConsistency(context, changedDecisionIds(questions, jobs));
};
