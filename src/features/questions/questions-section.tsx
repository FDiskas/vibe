import { CircleHelpIcon, SparklesIcon } from "lucide-react";
import { EmptyState } from "@/components/empty-state";
import { Button } from "@/components/ui/button";
import { useIdeaQuestionComments } from "@/db/queries";
import type { Attachment, Idea, JobLog, Question } from "@/db/rows";
import { useRequestJob } from "@/features/ai/use-request-job";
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
  const requestJob = useRequestJob();
  const comments = useIdeaQuestionComments(idea.id);
  const commentsByQuestion = Map.groupBy(comments, ({ questionId }) => questionId);
  const generation = useJob(jobs, "question-generation");
  return (
    <div className="grid min-w-0 gap-3">
      <JobStatus jobs={jobs} kind="question-generation">
        <ManualQuestionDialog ideaId={idea.id} />
      </JobStatus>
      {questions.length === 0 && !generation.isActive && (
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
        <Button
          variant="outline"
          disabled={generation.isActive}
          onClick={() =>
            requestJob({
              kind: "question-generation",
              ideaId: idea.id,
              targetId: null,
            })
          }
        >
          <SparklesIcon />
          Paklausti dar
        </Button>
        <ManualQuestionDialog ideaId={idea.id} />
      </div>
    </div>
  );
};
