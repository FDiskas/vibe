import { ArrowRightIcon } from "lucide-react";
import { InlineMarkdown } from "@/components/markdown/inline-markdown";
import { Button } from "@/components/ui/button";
import { useEvolu } from "@/db/evolu";
import { useIdeaQuestionComments } from "@/db/queries";
import type { Attachment, JobLog, Question } from "@/db/rows";
import type { PreparedImage } from "@/features/attachments/prepare-image";
import { useStoreImages } from "@/features/attachments/use-staged-images";
import { announce } from "@/features/automation/events";
import { CommentComposer } from "@/features/comments/comment-composer";
import { CommentThread } from "@/features/comments/comment-thread";
import { JobStatus, useJob } from "@/features/jobs/job-status";
import { JOB_BUSY } from "@/features/jobs/job-view";
import { Generate } from "@/features/routing/generate";

interface QuestionThreadProps {
  readonly question: Question;
  readonly jobs: ReadonlyArray<JobLog>;
  readonly attachments: ReadonlyArray<Attachment>;
  /** Shows the cards of the question, the only place where a decision is made. */
  readonly onChoose: () => void;
}

const hasNewSuggestion = ({
  suggestedCancelReason,
  suggestedDecisionMarkdown,
  decisionMarkdown,
}: Question): boolean =>
  Boolean(suggestedCancelReason) ||
  (Boolean(suggestedDecisionMarkdown) && suggestedDecisionMarkdown !== decisionMarkdown);

/** The talk about one question. It can only suggest, so the user still picks a card. */
export const QuestionThread = ({ question, jobs, attachments, onChoose }: QuestionThreadProps) => {
  const db = useEvolu();
  const storeImages = useStoreImages();
  const { id: questionId, ideaId } = question;
  const comments = useIdeaQuestionComments(ideaId).filter(
    (comment) => comment.questionId === questionId,
  );
  const reply = useJob(jobs, "question-reply", questionId);
  const isAnswered = comments.at(-1)?.author === "ai";

  const send = (bodyMarkdown: string, images: ReadonlyArray<PreparedImage>): void => {
    const { id } = db.insert("comment", { questionId, author: "user", bodyMarkdown });
    void storeImages(images, { ideaId, ownerKind: "comment", attachedToId: id });
    announce({ event: "question-message", ideaId, targetId: questionId });
  };

  return (
    <div className="grid min-w-0 gap-4">
      <h3 className="text-lg leading-snug font-semibold [overflow-wrap:anywhere]">
        <InlineMarkdown markdown={question.title} />
      </h3>
      <CommentThread comments={comments} attachments={attachments} />
      <JobStatus jobs={jobs} kind="question-reply" targetId={questionId} />
      {isAnswered && hasNewSuggestion(question) && (
        <div className="flex flex-wrap items-center gap-2 rounded-lg border border-primary/50 p-3 text-sm">
          <p className="min-w-40 flex-1">Amber atnaujino rekomendaciją. Sprendžiate jūs.</p>
          <Button variant="outline" onClick={onChoose}>
            Peržiūrėti variantus
            <ArrowRightIcon />
          </Button>
        </div>
      )}
      {comments.at(-1)?.author === "user" && !reply.isActive && (
        <Generate
          kind="question-reply"
          ideaId={ideaId}
          targetId={questionId}
          label="Gauti atsakymą"
          disabledReason={reply.isActive ? JOB_BUSY : null}
        />
      )}
      <CommentComposer
        draftName={`question-comment.${questionId}`}
        label="Klauskite arba papasakokite daugiau"
        lockReason={reply.isActive ? "Palaukite atsakymo" : null}
        onSend={send}
      />
    </div>
  );
};
