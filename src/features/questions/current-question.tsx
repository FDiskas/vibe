import { CircleCheckBigIcon, CircleHelpIcon } from "lucide-react";
import { Disclosure } from "@/components/disclosure";
import { EmptyState } from "@/components/empty-state";
import type { Attachment, Comment, JobLog, Question } from "@/db/rows";
import { QuestionCard } from "./question-card";
import { sortQuestions } from "./question-flow";

export const CURRENT_QUESTION_ID = "current-question";

interface CurrentQuestionProps {
  readonly questions: ReadonlyArray<Question>;
  readonly commentsOf: (question: Question) => ReadonlyArray<Comment>;
  readonly jobs: ReadonlyArray<JobLog>;
  readonly attachments: ReadonlyArray<Attachment>;
}

/** The question to answer now. More open questions wait behind one line. */
export const CurrentQuestion = ({ questions, commentsOf, ...shared }: CurrentQuestionProps) => {
  const [current, ...others] = sortQuestions(questions).filter(({ status }) => status === "open");
  if (!current)
    return questions.some(({ status }) => status === "resolved") ? (
      <EmptyState icon={CircleCheckBigIcon} title="Visi klausimai atsakyti" />
    ) : (
      <EmptyState icon={CircleHelpIcon} title="Klausimų dar nėra" />
    );
  return (
    <div className="grid min-w-0 gap-2">
      <div id={CURRENT_QUESTION_ID} className="min-w-0 rounded-lg border border-primary/50">
        <QuestionCard
          key={current.id}
          question={current}
          comments={commentsOf(current)}
          isInitiallyExpanded
          {...shared}
        />
      </div>
      {others.length > 0 && (
        <Disclosure title={`Kiti atviri klausimai: ${others.length}`}>
          <div className="divide-y rounded-lg border">
            {others.map((question) => (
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
