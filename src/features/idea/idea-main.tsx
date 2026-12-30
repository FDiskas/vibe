import { useIdeaQuestionComments } from "@/db/queries";
import type { Conflict } from "@/db/rows";
import type { OpenConflicts } from "@/features/consistency/conflict-mark";
import { PreciseSection } from "@/features/proposals/precise-section";
import { CurrentQuestion } from "@/features/questions/current-question";
import { DecisionList } from "@/features/questions/decision-list";
import { SuggestedQuestions } from "@/features/questions/suggested-questions";
import { DescriptionSection } from "./description-section";
import { SectionBlock } from "./section-block";
import type { IdeaScreenRows } from "./use-idea-rows";

interface IdeaMainProps {
  readonly rows: IdeaScreenRows;
  readonly openConflicts: ReadonlyArray<Conflict>;
  readonly onOpenConflicts: OpenConflicts;
}

/** What the user needs each day. Everything else is folded below or in a menu. */
export const IdeaMain = ({ rows, openConflicts, onOpenConflicts }: IdeaMainProps) => {
  const { idea, questions } = rows;
  const commentsByQuestion = Map.groupBy(
    useIdeaQuestionComments(idea.id),
    ({ questionId }) => questionId,
  );
  const shared = {
    commentsOf: ({ id }: (typeof questions)[number]) => commentsByQuestion.get(id) ?? [],
    jobs: rows.jobs,
    attachments: rows.attachments,
  };
  const suggested = questions.filter(({ status }) => status === "suggested");
  const hasOpenQuestion = questions.some(({ status }) => status === "open");
  const conflictMarks = { openConflicts, onOpenConflicts };
  return (
    <div className="grid min-w-0 gap-6 pb-6">
      <DescriptionSection {...rows} />
      <PreciseSection {...rows} onOpenConflicts={onOpenConflicts} />
      {suggested.length > 0 && (
        <SectionBlock title="Siūlomi klausimai">
          <SuggestedQuestions idea={idea} questions={suggested} />
        </SectionBlock>
      )}
      {(idea.status === "questions" || hasOpenQuestion) && (
        <SectionBlock title="Dabartinis klausimas">
          <CurrentQuestion questions={questions} {...shared} />
        </SectionBlock>
      )}
      <SectionBlock title="Sprendimai">
        <DecisionList questions={questions} {...shared} {...conflictMarks} />
      </SectionBlock>
    </div>
  );
};
