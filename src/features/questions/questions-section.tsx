import { CircleHelpIcon } from "lucide-react";
import { useState } from "react";
import { EmptyState } from "@/components/empty-state";
import { useIdeaQuestionComments } from "@/db/queries";
import type { Attachment, Idea, JobLog, Question } from "@/db/rows";
import { Generate } from "@/features/routing/generate";
import { JobStatus, useJob } from "@/features/jobs/job-status";
import { JOB_BUSY } from "@/features/jobs/job-view";
import { ManualQuestionDialog } from "./manual-question-dialog";
import { QuestionCard } from "./question-card";
import { expandedQuestionId, sortQuestions, type QuestionChoice } from "./question-flow";

/** One action at a time: the first set of questions, and later one more question. */
const FIRST_QUESTIONS = { kind: "question-batch", label: "Generuoti klausimus" } as const;
const MORE_QUESTIONS = { kind: "question-generation", label: "Atnaujinti klausimus" } as const;

interface QuestionsSectionProps {
  readonly idea: Idea;
  readonly questions: ReadonlyArray<Question>;
  readonly jobs: ReadonlyArray<JobLog>;
  readonly attachments: ReadonlyArray<Attachment>;
}

export const QuestionsSection = ({ idea, questions, jobs, attachments }: QuestionsSectionProps) => {
  const comments = useIdeaQuestionComments(idea.id);
  const commentsByQuestion = Map.groupBy(comments, ({ questionId }) => questionId);
  const batch = useJob(jobs, "question-batch");
  const generation = useJob(jobs, "question-generation");
  const action = questions.length === 0 ? FIRST_QUESTIONS : MORE_QUESTIONS;
  const [choice, setChoice] = useState<QuestionChoice | null>(null);
  const sorted = sortQuestions(questions);
  const expandedId = expandedQuestionId(sorted, choice);
  return (
    <div className="grid min-w-0 gap-4">
      <JobStatus jobs={jobs} kind="question-batch" />
      <JobStatus jobs={jobs} kind="question-generation" />
      {questions.length === 0 && !generation.isVisible && (
        <EmptyState icon={CircleHelpIcon} title="Klausimų dar nėra" />
      )}
      {sorted.length > 0 && (
        <div className="divide-y rounded-lg border">
          {sorted.map((question) => (
            <QuestionCard
              key={question.id}
              question={question}
              comments={commentsByQuestion.get(question.id) ?? []}
              jobs={jobs}
              attachments={attachments}
              isExpanded={question.id === expandedId}
              onExpandedChange={(isExpanded) =>
                setChoice({
                  id: isExpanded ? question.id : null,
                  wasOpen: question.status === "open",
                })
              }
            />
          ))}
        </div>
      )}
      <div className="flex flex-wrap items-center gap-2">
        <Generate
          key={action.kind}
          {...action}
          ideaId={idea.id}
          disabledReason={generation.isActive || batch.isActive ? JOB_BUSY : null}
        />
        <ManualQuestionDialog ideaId={idea.id} />
      </div>
    </div>
  );
};
