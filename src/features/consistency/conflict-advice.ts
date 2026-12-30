import type { Conflict, Question } from "@/db/rows";
import type { ConflictSide } from "@/shared/statuses";
import { parseSource } from "./conflict-source";

export interface ConflictAdvice {
  /** What the two statements are about, in plain words. */
  readonly topic: string;
  readonly side: ConflictSide;
  readonly why: string;
}

type AdvisedConflict = Pick<
  Conflict,
  "sourceA" | "sourceB" | "topic" | "recommendedSide" | "recommendedReason"
>;
type DecidedQuestion = Pick<Question, "id" | "title" | "resolvedAt">;

const questionOf = (
  source: string,
  questions: ReadonlyArray<DecidedQuestion>,
): DecidedQuestion | undefined => {
  const parsed = parseSource(source);
  return parsed.kind === "question" ? questions.find(({ id }) => id === parsed.id) : undefined;
};

/** A conflict without the advice of the model still gets one: the later decision knew more. */
export const adviseOnConflict = (
  conflict: AdvisedConflict,
  questions: ReadonlyArray<DecidedQuestion>,
): ConflictAdvice => {
  const a = questionOf(conflict.sourceA, questions);
  const b = questionOf(conflict.sourceB, questions);
  const titles = new Set([a, b].flatMap((question) => (question ? [question.title] : [])));
  const isNewerA = (a?.resolvedAt ?? "") > (b?.resolvedAt ?? "");
  const isOneDecision = conflict.sourceA === conflict.sourceB;
  return {
    topic: conflict.topic?.trim() || [...titles].join(" ir "),
    side: conflict.recommendedSide ?? (isNewerA ? "A" : "B"),
    why: conflict.recommendedSide
      ? conflict.recommendedReason?.trim() || "Geriau dera su kitais sprendimais"
      : isOneDecision
        ? "Parašyta vėliau tame pačiame sprendime"
        : "Šis sprendimas priimtas vėliau",
  };
};
