import { MessagesSquareIcon } from "lucide-react";
import { EmptyState } from "@/components/empty-state";
import { useEvolu } from "@/db/evolu";
import type { Attachment, Idea, IdeaComment, JobLog, Proposal } from "@/db/rows";
import { announce } from "@/features/automation/events";
import { Generate } from "@/features/routing/generate";
import type { PreparedImage } from "@/features/attachments/prepare-image";
import { useStoreImages } from "@/features/attachments/use-staged-images";
import { CommentComposer } from "@/features/comments/comment-composer";
import { CommentThread } from "@/features/comments/comment-thread";
import { JobStatus, useJob } from "@/features/jobs/job-status";
import { JOB_BUSY } from "@/features/jobs/job-view";
import { ProposalPanel } from "@/features/proposals/proposal-panel";
import { pendingProposal } from "@/features/proposals/proposal-store";

interface DiscussionSectionProps {
  readonly idea: Idea;
  readonly comments: ReadonlyArray<IdeaComment>;
  readonly jobs: ReadonlyArray<JobLog>;
  readonly proposals: ReadonlyArray<Proposal>;
  readonly attachments: ReadonlyArray<Attachment>;
}

export const DiscussionSection = ({
  idea,
  comments,
  jobs,
  proposals,
  attachments,
}: DiscussionSectionProps) => {
  const db = useEvolu();
  const storeImages = useStoreImages();
  const discussion = useJob(jobs, "idea-discussion");
  const reply = useJob(jobs, "idea-reply");
  const isBusy = discussion.isActive || reply.isActive;
  const busyReason = isBusy ? JOB_BUSY : null;
  const proposal = pendingProposal(proposals, "description");

  const send = (bodyMarkdown: string, images: ReadonlyArray<PreparedImage>): void => {
    const { id } = db.insert("ideaComment", {
      ideaId: idea.id,
      author: "user",
      bodyMarkdown,
    });
    void storeImages(images, {
      ideaId: idea.id,
      ownerKind: "comment",
      attachedToId: id,
    });
    announce({ event: "idea-message", ideaId: idea.id });
  };

  return (
    <div className="grid min-w-0 gap-4">
      {comments.length === 0 && (
        <EmptyState icon={MessagesSquareIcon} title="Paklauskite Amber, ar idėja verta dėmesio">
          <Generate
            kind="idea-discussion"
            ideaId={idea.id}
            label="Gauti Amber nuomonę"
            disabledReason={busyReason}
          />
        </EmptyState>
      )}
      <CommentThread comments={comments} attachments={attachments} />
      <JobStatus jobs={jobs} kind="idea-discussion" />
      <JobStatus jobs={jobs} kind="idea-reply" />
      {proposal && (
        <ProposalPanel
          key={proposal.id}
          idea={idea}
          proposal={proposal}
          title="Siūlomas aprašymas"
          original={idea.descriptionMarkdown}
        />
      )}
      {comments.at(-1)?.author === "user" && (
        <Generate
          kind="idea-reply"
          ideaId={idea.id}
          label="Gauti atsakymą"
          disabledReason={busyReason}
        />
      )}
      <CommentComposer
        draftName={`idea-comment.${idea.id}`}
        label="Parašykite mintį arba klausimą"
        lockReason={isBusy ? "Palaukite atsakymo" : null}
        onSend={send}
      />
    </div>
  );
};
