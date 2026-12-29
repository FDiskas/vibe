import { MessagesSquareIcon, SparklesIcon } from "lucide-react";
import { EmptyState } from "@/components/empty-state";
import { Button } from "@/components/ui/button";
import { useEvolu } from "@/db/evolu";
import { useIdeaRows } from "@/db/queries";
import type { Attachment, Idea, JobLog, Proposal } from "@/db/rows";
import { useRequestJob } from "@/features/ai/use-request-job";
import { useAttachFiles } from "@/features/attachments/use-attachments";
import { CommentComposer } from "@/features/comments/comment-composer";
import { CommentThread } from "@/features/comments/comment-thread";
import { JobStatus, useJob } from "@/features/jobs/job-status";
import { ProposalPanel } from "@/features/proposals/proposal-panel";
import { pendingProposal } from "@/features/proposals/proposal-store";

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
  const requestJob = useRequestJob();
  const attachFiles = useAttachFiles();
  const discussion = useJob(jobs, "idea-discussion");
  const reply = useJob(jobs, "idea-reply");
  const isBusy = discussion.isActive || reply.isActive;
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
    void requestJob({ kind: "idea-reply", ideaId: idea.id, targetId: null });
  };

  return (
    <div className="grid min-w-0 gap-4">
      {comments.length === 0 && !latest.isVisible && (
        <EmptyState icon={MessagesSquareIcon} title="Paklauskite Amber, ar idėja verta dėmesio" />
      )}
      <CommentThread comments={comments} attachments={attachments} />
      {latest.job && <JobStatus jobs={jobs} kind={latest.job.jobKind} />}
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
        <Button
          variant={comments.length === 0 ? "default" : "outline"}
          className="justify-self-start"
          disabled={isBusy}
          onClick={() =>
            requestJob({
              kind: "idea-discussion",
              ideaId: idea.id,
              targetId: null,
            })
          }
        >
          <SparklesIcon />
          Aptarti idėją
        </Button>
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
