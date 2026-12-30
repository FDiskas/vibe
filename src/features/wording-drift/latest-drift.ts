import { createIdFromString } from "@evolu/common";
import type { Idea, JobLog } from "@/db/rows";
import type { DecidedQuestion } from "@/features/ai/idea-context";
import { checkRecordOf, type WordingDifference } from "@/features/consistency/check-record";
import { decisionSetVersion } from "@/features/consistency/decision-set";

export const DRIFT_NEEDS_CONFIRMED =
  "Pirma patvirtinkite tikslų aprašymą, paruoštą iš dabartinių sprendimų";

export const descriptionKeyOf = ({
  descriptionMarkdown,
}: Pick<Idea, "descriptionMarkdown">): string => createIdFromString(descriptionMarkdown);

interface DriftRows {
  readonly idea: Pick<Idea, "descriptionMarkdown">;
  readonly questions: ReadonlyArray<DecidedQuestion>;
  readonly jobs: ReadonlyArray<Pick<JobLog, "status" | "queuedAt" | "resultJson">>;
}

/** The differences of the last check, while neither the decisions nor the text changed since. */
export const latestDrift = ({ idea, questions, jobs }: DriftRows): WordingDifference[] => {
  const record = jobs
    .filter(({ status }) => status === "done")
    .toSorted((a, b) => a.queuedAt.localeCompare(b.queuedAt))
    .map(checkRecordOf)
    .findLast((stored) => stored?.check === "wording-drift");
  const isCurrent =
    record?.version === decisionSetVersion(questions) &&
    record.descriptionKey === descriptionKeyOf(idea);
  return isCurrent ? record.differences : [];
};
