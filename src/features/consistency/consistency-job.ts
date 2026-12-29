import { explicitConflicts } from "./rules";
import { consistencyTask, resolveFindings, sourceLabel } from "./consistency-answer";
import { loadIdeaRows } from "@/db/queries";
import type { QuestionId } from "@/db/schema";
import { loadIdea } from "@/features/board/idea-store";
import type { JobContext, JobHandler } from "@/features/jobs/job-runner";
import { toFlag } from "@/db/values";
import { applyFoundConflicts } from "./conflict-store";
import { buildConsistencyContext, parseSource } from "./consistency-context";
import { changedDecisionIds } from "./consistency-freshness";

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

  const { conflicts, affectedLabels } = await ask(consistencyTask(context, changedLabels));
  const found = [...deterministic, ...resolveFindings(context, conflicts)];
  await applyFoundConflicts(db, ideaId, found);

  if (changedLabels.length > 0) {
    for (const label of new Set(affectedLabels)) {
      const source = parseSource(sources.get(sourceLabel(label)) ?? "");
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
