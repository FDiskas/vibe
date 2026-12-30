import type { IdeaFacts } from "./idea-facts";
import { STAGES, type Stage, type WizardStep } from "./wizard-step";

/** Less finished ideas than this tell nothing about the next one. */
const MIN_SAMPLES = 3;

export interface QuestionRange {
  readonly from: number;
  readonly to: number;
}

/** How many questions the finished ideas of this user needed. Null when too few of them exist. */
export const usualQuestionRange = (counts: ReadonlyArray<number>): QuestionRange | null => {
  const known = counts.filter((count) => count > 0).toSorted((a, b) => a - b);
  if (known.length < MIN_SAMPLES) return null;
  const last = known.length - 1;
  // The middle half of the ideas. One very short or very long idea does not move it.
  return { from: known[Math.floor(last / 4)] ?? 0, to: known[Math.ceil((last * 3) / 4)] ?? 0 };
};

interface QuestionProgress {
  readonly questionId: string | null;
  readonly facts: Pick<IdeaFacts, "answered" | "waiting" | "postponed" | "search">;
  readonly usual: QuestionRange | null;
}

/**
 * Names the number of the question. An exact total stands there only when Amber has nothing more to
 * ask. Before that the app can only tell what is usual, and only while that still holds.
 */
export const describeQuestionProgress = ({
  questionId,
  facts,
  usual,
}: QuestionProgress): string => {
  const { answered, waiting, postponed, search } = facts;
  const position = answered.findIndex(({ id }) => id === questionId);
  const number = position === -1 ? answered.length + 1 : position + 1;
  const isAsking = questionId !== null || search === "active" || search === "problem";
  if (!isAsking && answered.length > 0) return `Atsakyta klausimų: ${answered.length}`;
  const known = answered.length + waiting.length + postponed.length;
  if (search === "closed") return `Klausimas ${Math.min(number, known)} iš ${known}`;
  if (usual === null || number > usual.from) return `Klausimas ${number}`;
  const range = usual.from === usual.to ? `apie ${usual.to}` : `${usual.from}–${usual.to}`;
  return `Klausimas ${number} · paprastai būna ${range}`;
};

export interface StageMark {
  readonly stage: Stage;
  readonly state: "done" | "current" | "ahead";
}

/** The stages of the path. Contradictions stand there only while there are any. */
export const stageMarks = ({ stage }: WizardStep, hasConflicts: boolean): StageMark[] => {
  const shown = STAGES.filter(
    (each) => each !== "conflicts" || hasConflicts || stage === "conflicts",
  );
  const current = shown.indexOf(stage);
  return shown.map((each, index) => ({
    stage: each,
    state: index === current ? "current" : index < current ? "done" : "ahead",
  }));
};
