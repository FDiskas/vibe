import { Disclosure } from "@/components/disclosure";
import type { Attachment, Comment, Conflict, JobLog, Question } from "@/db/rows";
import {
  ConflictMark,
  isInConflict,
  type OpenConflicts,
} from "@/features/consistency/conflict-mark";
import { questionSource } from "@/features/consistency/consistency-context";
import { QuestionCard } from "./question-card";
import { sortQuestions } from "./question-flow";

interface DecisionListProps {
  readonly questions: ReadonlyArray<Question>;
  readonly commentsOf: (question: Question) => ReadonlyArray<Comment>;
  readonly jobs: ReadonlyArray<JobLog>;
  readonly attachments: ReadonlyArray<Attachment>;
  readonly openConflicts: ReadonlyArray<Conflict>;
  readonly onOpenConflicts: OpenConflicts;
}

export const DecisionList = ({
  questions,
  commentsOf,
  openConflicts,
  onOpenConflicts,
  ...shared
}: DecisionListProps) => {
  const sorted = sortQuestions(questions);
  const cancelled = sorted.filter(({ status }) => status === "cancelled");
  const decided = sorted.filter(({ status }) => status === "resolved");
  return (
    <div className="grid min-w-0 gap-2">
      {decided.length === 0 ? (
        <p className="text-sm text-muted-foreground">Sprendimai atsiras čia, kai atsakysite.</p>
      ) : (
        <div className="divide-y rounded-lg border">
          {decided.map((question) => (
            <QuestionCard
              key={question.id}
              question={question}
              comments={commentsOf(question)}
              mark={
                isInConflict(openConflicts, questionSource(question.id)) && (
                  <ConflictMark label="Prieštarauja" onOpen={onOpenConflicts} />
                )
              }
              {...shared}
            />
          ))}
        </div>
      )}
      {cancelled.length > 0 && (
        <Disclosure title={`Atšaukti klausimai: ${cancelled.length}`}>
          <div className="divide-y rounded-lg border">
            {cancelled.map((question) => (
              <QuestionCard
                key={question.id}
                question={question}
                comments={commentsOf(question)}
                {...shared}
              />
            ))}
          </div>
        </Disclosure>
      )}
    </div>
  );
};
