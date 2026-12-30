import {
  BanIcon,
  ChevronDownIcon,
  CircleHelpIcon,
  CircleCheckBigIcon,
  EyeIcon,
  RotateCcwIcon,
} from "lucide-react";
import { useState, type ReactNode } from "react";
import { MarkdownView } from "@/components/markdown/markdown-view";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { useEvolu } from "@/db/evolu";
import type { Attachment, Comment, JobLog, Question } from "@/db/rows";
import { announce } from "@/features/automation/events";
import { Generate } from "@/features/routing/generate";
import type { PreparedImage } from "@/features/attachments/prepare-image";
import { useStoreImages } from "@/features/attachments/use-staged-images";
import { CommentComposer } from "@/features/comments/comment-composer";
import { CommentThread } from "@/features/comments/comment-thread";
import { JobSignal } from "@/features/jobs/job-signal";
import { JobStatus, useJob } from "@/features/jobs/job-status";
import { JOB_BUSY } from "@/features/jobs/job-view";
import { isMetaQuestion, questionRole, type QuestionRole } from "./meta-question";
import { MetaQuestionNote } from "./meta-question-note";
import { DecisionMarks, DecisionReason } from "./decision-reason";
import { ManualDecision, SuggestedDecision, useCancelQuestion } from "./decision-panel";
import { reopenQuestion, setNeedsReview } from "./question-store";

const STATUS_ICONS = {
  open: CircleHelpIcon,
  resolved: CircleCheckBigIcon,
  cancelled: BanIcon,
  suggested: CircleHelpIcon,
};
const STATUS_LABELS = {
  open: "Laukia atsakymo",
  resolved: "Atsakyta",
  cancelled: "Atšauktas",
  suggested: "Siūlomas",
};

const ROLE_LABELS: Record<Exclude<QuestionRole, "product">, string> = {
  meta: "Meta",
  mismatched: "Neatsako į klausimą",
  resolution: "Įrašyta į sprendimus",
};

interface QuestionThreadProps {
  readonly question: Question;
  readonly comments: ReadonlyArray<Comment>;
  readonly jobs: ReadonlyArray<JobLog>;
  readonly attachments: ReadonlyArray<Attachment>;
}

const QuestionDiscussion = ({ question, comments, jobs, attachments }: QuestionThreadProps) => {
  const db = useEvolu();

  const storeImages = useStoreImages();
  const reply = useJob(jobs, "question-reply", question.id);
  const busyReason = reply.isActive ? JOB_BUSY : null;
  const { id: questionId, ideaId } = question;

  const send = (bodyMarkdown: string, images: ReadonlyArray<PreparedImage>): void => {
    const { id } = db.insert("comment", {
      questionId,
      author: "user",
      bodyMarkdown,
    });
    void storeImages(images, { ideaId, ownerKind: "comment", attachedToId: id });
    if (question.status === "open")
      announce({ event: "question-message", ideaId, targetId: questionId });
  };

  return (
    <>
      <CommentThread comments={comments} attachments={attachments} />
      <JobStatus jobs={jobs} kind="question-reply" targetId={questionId} />
      {question.status === "open" && (
        <>
          <SuggestedDecision question={question} />
          <JobStatus jobs={jobs} kind="suggestion" targetId={questionId} />
          {comments.at(-1)?.author === "user" && (
            <Generate
              kind="question-reply"
              ideaId={ideaId}
              targetId={questionId}
              label="Generuoti atsakymą"
              disabledReason={busyReason}
            />
          )}
          <CommentComposer
            draftName={`question-comment.${questionId}`}
            label="Atsakykite arba klauskite"
            lockReason={reply.isActive ? "Palaukite atsakymo" : null}
            onSend={send}
          />
        </>
      )}
    </>
  );
};

const QuestionActions = ({ question }: Pick<QuestionThreadProps, "question">) => {
  const db = useEvolu();
  const cancel = useCancelQuestion(question);
  return (
    <>
      {question.needsReview ? (
        <Button variant="outline" onClick={() => setNeedsReview(db, question.id, false)}>
          <EyeIcon />
          Peržiūrėjau
        </Button>
      ) : null}
      {question.status === "open" && !isMetaQuestion(question) && (
        <Button variant="ghost" className="text-muted-foreground" onClick={cancel}>
          <BanIcon />
          Atšaukti klausimą
        </Button>
      )}
      {question.status !== "open" && (
        <Button
          variant="ghost"
          className="text-muted-foreground"
          onClick={() => reopenQuestion(db, question)}
        >
          <RotateCcwIcon />
          Atverti iš naujo
        </Button>
      )}
    </>
  );
};

/** The row of a closed question still tells what waits inside. */
const QuestionMarks = ({ question, jobs }: Pick<QuestionThreadProps, "question" | "jobs">) => {
  const isOpen = question.status === "open";
  const hasSuggestion = question.suggestedDecisionMarkdown ?? question.suggestedCancelReason;
  return (
    <>
      {isOpen && <JobSignal jobs={jobs.filter(({ targetId }) => targetId === question.id)} />}
      {isOpen && hasSuggestion && <Badge variant="secondary">Yra pasiūlymas</Badge>}
      {question.needsReview ? <Badge variant="outline">Peržiūrėti</Badge> : null}
    </>
  );
};

interface QuestionCardProps extends QuestionThreadProps {
  readonly isInitiallyExpanded?: boolean;
  /** A control beside the row, which a closed question still shows. */
  readonly mark?: ReactNode;
}

export const QuestionCard = ({
  isInitiallyExpanded = false,
  mark,
  ...thread
}: QuestionCardProps) => {
  const { question, jobs } = thread;
  const [isExpanded, setIsExpanded] = useState(isInitiallyExpanded);
  const StatusIcon = STATUS_ICONS[question.status];
  const role = questionRole(question);
  return (
    <Collapsible
      open={isExpanded}
      onOpenChange={setIsExpanded}
      data-question-status={question.status}
      className="min-w-0"
    >
      <div className="flex min-w-0 flex-wrap items-center">
        <CollapsibleTrigger asChild>
          <Button
            variant="ghost"
            className="group h-auto min-h-13 min-w-48 flex-1 justify-start px-4 py-2 text-left whitespace-normal"
          >
            <StatusIcon
              aria-label={STATUS_LABELS[question.status]}
              className={question.status === "resolved" ? "text-primary" : "text-muted-foreground"}
            />
            <span className="min-w-0 flex-1 break-words">{question.title}</span>
            {role !== "product" && <Badge variant="outline">{ROLE_LABELS[role]}</Badge>}
            <DecisionMarks question={question} />
            {!isExpanded && <QuestionMarks question={question} jobs={jobs} />}
            <ChevronDownIcon className="text-muted-foreground transition-transform group-data-[state=open]:rotate-180" />
          </Button>
        </CollapsibleTrigger>
        {mark}
      </div>
      {role !== "product" && question.status !== "cancelled" && (
        <MetaQuestionNote question={question} role={role} />
      )}
      <CollapsibleContent className="grid min-w-0 gap-4 px-4 pt-1 pb-4">
        {question.bodyMarkdown && <MarkdownView markdown={question.bodyMarkdown} />}
        {question.status === "resolved" && question.decisionMarkdown && (
          <div className="grid gap-1 rounded-md bg-primary/10 p-3">
            <p className="text-xs font-medium text-muted-foreground">Sprendimas</p>
            <MarkdownView markdown={question.decisionMarkdown} />
            <DecisionReason question={question} />
          </div>
        )}
        <QuestionDiscussion {...thread} />
        {question.status === "cancelled" ? (
          <div className="flex flex-wrap gap-2">
            <QuestionActions question={question} />
          </div>
        ) : (
          <ManualDecision question={question}>
            <QuestionActions question={question} />
          </ManualDecision>
        )}
      </CollapsibleContent>
    </Collapsible>
  );
};
