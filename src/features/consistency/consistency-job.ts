import { explicitConflicts } from "./rules";
import { withoutSettled } from "./conflict-identity";
import { consistencyTask, resolveFindings, reviewedPairs, sourceLabel } from "./consistency-answer";
import { loadIdeaRows } from "@/db/queries";
import type { QuestionId } from "@/db/schema";
import { loadIdea } from "@/features/board/idea-store";
import type { JobContext, JobHandler } from "@/features/jobs/job-runner";
import { toFlag } from "@/db/values";
import { applyFoundConflicts } from "./conflict-store";
import { buildConsistencyContext, parseSource } from "./consistency-context";
import { changedDecisionIds } from "./consistency-freshness";

/** Checks the idea once and returns how many contradictions wait for the user. */
export const checkConsistency = async (
  { db, ideaId, ask }: Pick<JobContext, "db" | "ideaId" | "ask">,
  changedQuestionIds: ReadonlyArray<string>,
): Promise<number> => {
  const [idea, questions, glossary, conflicts] = await Promise.all([
    loadIdea(db, ideaId),
    loadIdeaRows(db, "question", ideaId),
    loadIdeaRows(db, "glossaryTerm", ideaId),
    loadIdeaRows(db, "conflict", ideaId),
  ]);
  if (!idea) return 0;
  const deterministic = explicitConflicts(idea.descriptionMarkdown, questions, glossary);
  const context = buildConsistencyContext({
    idea,
    questions,
    glossary,
  });
  const { sources } = context;
  const changedLabels = [...sources].flatMap(([label, source]) => {
    const parsed = parseSource(source);
    return parsed.kind === "question" && changedQuestionIds.includes(parsed.id) ? [label] : [];
  });

  const answer = await ask(
    consistencyTask(context, {
      changed: changedLabels,
      reviewed: reviewedPairs(context, conflicts),
    }),
  );
  // The user can dismiss a conflict while the model works.
  const stored = await loadIdeaRows(db, "conflict", ideaId);
  const found = withoutSettled(
    [...deterministic, ...resolveFindings(context, answer.conflicts)],
    stored,
  );
  await applyFoundConflicts(db, ideaId, found);

  if (changedLabels.length > 0) {
    const inConflict = new Set(found.flatMap(({ sourceA, sourceB }) => [sourceA, sourceB]));
    const affected = new Set(
      answer.affectedLabels.map((label) => sources.get(sourceLabel(label)) ?? ""),
    );
    for (const source of affected.intersection(inConflict)) {
      const parsed = parseSource(source);
      if (parsed.kind === "question" && !changedQuestionIds.includes(parsed.id)) {
        db.update("question", {
          id: parsed.id as QuestionId,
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
  return { found: await checkConsistency(context, changedDecisionIds(questions, jobs)) };
};
