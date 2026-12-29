import { CircleHelpIcon } from "lucide-react";
import { EmptyState } from "@/components/empty-state";
import { useIdeaQuestionComments } from "@/db/queries";
import type { Attachment, Idea, JobLog, Question } from "@/db/rows";
import { Generate } from "@/features/routing/generate";
import { JobStatus, useJob } from "@/features/jobs/job-status";
import { ManualQuestionDialog } from "./manual-question-dialog";
import { QuestionCard } from "./question-card";
import { sortQuestions } from "./question-flow";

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
  return (
    <div className="grid min-w-0 gap-3">
      <JobStatus jobs={jobs} kind="question-batch" />
      <JobStatus jobs={jobs} kind="question-generation" />
      {questions.length === 0 && !generation.isVisible && (
        <EmptyState icon={CircleHelpIcon} title="Klausimų dar nėra" />
      )}
      {sortQuestions(questions).map((question) => (
        <QuestionCard
          key={question.id}
          question={question}
          comments={commentsByQuestion.get(question.id) ?? []}
          jobs={jobs}
          attachments={attachments}
        />
      ))}
      <div className="flex flex-wrap gap-2">
        <Generate
          kind="question-generation"
          ideaId={idea.id}
          label="Paklausti dar"
          disabled={generation.isActive || batch.isActive}
        />
        <Generate
          kind="question-batch"
          ideaId={idea.id}
          label="Generuoti iki 10 klausimų"
          disabled={generation.isActive || batch.isActive}
        />
        <ManualQuestionDialog ideaId={idea.id} />
      </div>
    </div>
  );
};
