import type { Conflict } from "@/db/rows";
import { resolvedQuestions, type DecidedQuestion } from "@/features/ai/idea-context";
import { isSettled } from "./conflict-identity";
import { parseSource, questionSource } from "./conflict-source";

type StoredConflict = Pick<Conflict, "status" | "sourceA" | "sourceB" | "isUncertain">;

export interface ConflictGroups<C> {
  /** Two accepted decisions that cannot both hold. */
  readonly open: C[];
  /** The model or the citation is not sure. The user looks at it, and it blocks nothing. */
  readonly toVerify: C[];
  /** Settled, or about something that is no accepted decision now. */
  readonly closed: C[];
}

const isUnknown = (source: string): boolean => parseSource(source).kind === "unknown";

/** Reads the state from the decisions and writes nothing, so old conflicts stay as they are. */
export const groupConflicts = <C extends StoredConflict>(
  conflicts: ReadonlyArray<C>,
  questions: ReadonlyArray<DecidedQuestion>,
): ConflictGroups<C> => {
  const accepted = new Set(resolvedQuestions(questions).map(({ id }) => questionSource(id)));
  const stateOf = (conflict: C): keyof ConflictGroups<C> => {
    const sources = [conflict.sourceA, conflict.sourceB];
    const isCurrent = sources.every((source) => accepted.has(source) || isUnknown(source));
    if (isSettled(conflict) || !isCurrent) return "closed";
    return conflict.isUncertain || sources.some(isUnknown) ? "toVerify" : "open";
  };
  const { open = [], toVerify = [], closed = [] } = Object.groupBy(conflicts, stateOf);
  return { open, toVerify, closed };
};

/** The contradictions that wait for the user. */
export const openConflicts = <C extends StoredConflict>(
  conflicts: ReadonlyArray<C>,
  questions: ReadonlyArray<DecidedQuestion>,
): C[] => groupConflicts(conflicts, questions).open;
