import { loadIdeaRows } from "@/db/queries";
import type { IdeaId, QuestionId } from "@/db/schema";
import type { Db } from "@/db/evolu";
import type { JobContext, JobHandler, JobResult } from "@/features/jobs/job-runner";
import { setNeedsReview } from "@/features/questions/question-store";
import { CHECK_RULES, findCheckOf, type ContradictionsRecord, type Finding } from "./check-record";
import { hasSameConflicts, uniqueConflicts } from "./conflict-identity";
import { parseSource } from "./conflict-source";
import { applyFindings } from "./conflict-store";
import { consistencyTask, resolveFindings, settledPairs, sourceLabel } from "./consistency-answer";
import { changedDecisionIds } from "./consistency-freshness";
import { buildDecisionSet, labelsOfQuestions } from "./decision-set";
import { explicitConflicts } from "./rules";

interface CheckOutcome extends Pick<ContradictionsRecord, "isRepeated" | "isUnstable"> {
  readonly version: string;
  readonly findings: Finding[];
  readonly isWithoutModel: boolean;
}

interface CheckResult extends JobResult {
  readonly open: ReadonlyArray<Finding>;
}

const saveOutcome = async (
  db: Db,
  ideaId: IdeaId,
  { isWithoutModel, ...outcome }: CheckOutcome,
): Promise<CheckResult> => {
  const { open, excluded, toVerify } = await applyFindings(db, ideaId, outcome.findings);
  const record: ContradictionsRecord = {
    check: "contradictions",
    rules: CHECK_RULES,
    ...outcome,
    excluded,
    toVerify,
  };
  return { open, found: open.length, record, isWithoutModel };
};

/** Asks the user to look at the older decisions that a changed one contradicts. */
const markAffected = (
  db: Db,
  affectedSources: ReadonlySet<string>,
  { open, changedIds }: { open: ReadonlyArray<Finding>; changedIds: ReadonlyArray<string> },
): void => {
  const inConflict = new Set(open.flatMap(({ sourceA, sourceB }) => [sourceA, sourceB]));
  for (const source of affectedSources.intersection(inConflict)) {
    const parsed = parseSource(source);
    if (parsed.kind === "question" && !changedIds.includes(parsed.id))
      setNeedsReview(db, parsed.id as QuestionId, true);
  }
};

/**
 * Compares the accepted decisions with each other. Equal decisions give the stored result, also
 * with another model or on another device, so a new check cannot invent a new contradiction.
 */
export const checkConsistency = async (
  { db, ideaId, ask }: Pick<JobContext, "db" | "ideaId" | "ask">,
  changedIds: ReadonlyArray<string>,
): Promise<CheckResult> => {
  const [questions, conflicts, jobs] = await Promise.all([
    loadIdeaRows(db, "question", ideaId),
    loadIdeaRows(db, "conflict", ideaId),
    loadIdeaRows(db, "jobLog", ideaId),
  ]);
  const set = buildDecisionSet(questions);
  const { version } = set;
  const earlier = findCheckOf(jobs, version);
  if (earlier || set.sources.size === 0)
    return saveOutcome(db, ideaId, {
      version,
      findings: earlier?.findings ?? [],
      isRepeated: earlier !== null,
      isUnstable: false,
      isWithoutModel: true,
    });

  const changed = labelsOfQuestions(set, changedIds);
  const answer = await ask(
    consistencyTask(set, { changed, settled: settledPairs(set, conflicts) }),
  );
  const findings = uniqueConflicts([
    ...explicitConflicts(set).map((conflict) => ({ ...conflict, isUncertain: false })),
    ...resolveFindings(set, answer.conflicts),
  ]);
  // Another device or tab can finish a check of the same decisions while the model works.
  const rival = findCheckOf(await loadIdeaRows(db, "jobLog", ideaId), version);
  const result = await saveOutcome(db, ideaId, {
    version,
    findings: rival?.findings ?? findings,
    isRepeated: false,
    isUnstable: rival !== null && !hasSameConflicts(rival.findings, findings),
    isWithoutModel: false,
  });
  if (changed.length > 0) {
    const affected = answer.affectedLabels.map(
      (label) => set.sources.get(sourceLabel(label)) ?? "",
    );
    markAffected(db, new Set(affected), { open: result.open, changedIds });
  }
  return result;
};

export const consistencyJob: JobHandler = async (context) => {
  const { db, ideaId } = context;
  const [questions, jobs] = await Promise.all([
    loadIdeaRows(db, "question", ideaId),
    loadIdeaRows(db, "jobLog", ideaId),
  ]);
  return checkConsistency(context, changedDecisionIds(questions, jobs));
};
