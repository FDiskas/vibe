import { MessagesSquareIcon } from "lucide-react";
import { EmptyState } from "@/components/empty-state";
import { useEvolu } from "@/db/evolu";
import { useIdeaRows } from "@/db/queries";
import type { Attachment, Idea, JobLog, Proposal } from "@/db/rows";
import { announce } from "@/features/automation/events";
import { Generate } from "@/features/routing/generate";
import { useAttachFiles } from "@/features/attachments/use-attachments";
import { CommentComposer } from "@/features/comments/comment-composer";
import { CommentThread } from "@/features/comments/comment-thread";
import { JobStatus, useJob } from "@/features/jobs/job-status";
import { JOB_BUSY } from "@/features/jobs/job-view";
import { ProposalPanel } from "@/features/proposals/proposal-panel";
import { pendingProposal } from "@/features/proposals/proposal-store";
import { SectionBlock } from "./section-block";

interface DiscussionSectionProps {
  readonly idea: Idea;
  readonly jobs: ReadonlyArray<JobLog>;
  readonly proposals: ReadonlyArray<Proposal>;
  readonly attachments: ReadonlyArray<Attachment>;
}

export const DiscussionSection = ({
  idea,
  jobs,
  proposals,
  attachments,
}: DiscussionSectionProps) => {
  const db = useEvolu();
  const comments = useIdeaRows("ideaComment", idea.id);

  const attachFiles = useAttachFiles();
  const discussion = useJob(jobs, "idea-discussion");
  const reply = useJob(jobs, "idea-reply");
  const isBusy = discussion.isActive || reply.isActive;
  const busyReason = isBusy ? JOB_BUSY : null;
  const latest =
    (reply.job?.queuedAt ?? "") > (discussion.job?.queuedAt ?? "") ? reply : discussion;
  const canRetryDiscussion = latest === discussion && discussion.isVisible && !isBusy;
  const proposal = pendingProposal(proposals, "description");

  const send = (bodyMarkdown: string, files: ReadonlyArray<File>): void => {
    const { id } = db.insert("ideaComment", {
      ideaId: idea.id,
      author: "user",
      bodyMarkdown,
    });
    void attachFiles(files, {
      ideaId: idea.id,
      ownerKind: "comment",
      attachedToId: id,
    });
    announce({ event: "idea-message", ideaId: idea.id });
  };

  return (
    <SectionBlock title="Aptarimas">
      {comments.length === 0 && !latest.isVisible && (
        <EmptyState icon={MessagesSquareIcon} title="Paklauskite Amber, ar idėja verta dėmesio" />
      )}
      <CommentThread comments={comments} attachments={attachments} />
      {latest.job && (
        <JobStatus jobs={jobs} kind={latest === reply ? "idea-reply" : "idea-discussion"} />
      )}
      {proposal && (
        <ProposalPanel
          key={proposal.id}
          idea={idea}
          proposal={proposal}
          title="Siūlomas aprašymas"
          original={idea.descriptionMarkdown}
        />
      )}
      {/* The problem above has its own button that starts the discussion again. */}
      {!canRetryDiscussion && (
        <Generate
          kind="idea-discussion"
          ideaId={idea.id}
          label="Aptarti idėją"
          primary={!comments.length}
          disabledReason={busyReason}
        />
      )}
      {comments.at(-1)?.author === "user" && (
        <Generate
          kind="idea-reply"
          ideaId={idea.id}
          label="Generuoti atsakymą"
          disabledReason={busyReason}
        />
      )}
      <CommentComposer
        draftName={`idea-comment.${idea.id}`}
        label="Parašykite mintį arba klausimą"
        lockReason={isBusy ? "Palaukite atsakymo" : null}
        onSend={send}
      />
    </SectionBlock>
  );
};
