import { BotIcon, CheckIcon, UserIcon } from "lucide-react";
import { cn } from "cn";
import { MarkdownView } from "@/components/markdown/markdown-view";
import { Badge } from "@/components/ui/badge";
import type { Attachment, Comment, IdeaComment } from "@/db/rows";
import { AttachmentGallery } from "@/features/attachments/attachment-gallery";
import { formatDateTime } from "@/lib/format";

type ThreadComment = Pick<Comment | IdeaComment, "id" | "author" | "bodyMarkdown" | "createdAt"> &
  Partial<Pick<Comment, "isAcceptedDecision">>;

interface CommentThreadProps {
  readonly comments: ReadonlyArray<ThreadComment>;
  readonly attachments: ReadonlyArray<Attachment>;
}

export const CommentThread = ({ comments, attachments }: CommentThreadProps) =>
  comments.length > 0 && (
    <ol className="grid gap-3">
      {comments.map(({ id, author, bodyMarkdown, createdAt, isAcceptedDecision }) => {
        const AuthorIcon = author === "ai" ? BotIcon : UserIcon;
        const isAccepted = Boolean(isAcceptedDecision);
        return (
          <li
            key={id}
            data-accepted={isAccepted || undefined}
            className={cn(
              "grid min-w-0 gap-1.5 rounded-md px-3 py-2",
              author === "ai" ? "bg-muted" : "border",
              isAccepted && "border border-primary bg-primary/10",
            )}
          >
            <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
              <AuthorIcon className="size-3.5" aria-hidden />
              <span className="font-medium">{author === "ai" ? "Amber" : "Aš"}</span>
              <time dateTime={createdAt}>{formatDateTime(createdAt)}</time>
              {isAccepted && (
                <Badge>
                  <CheckIcon />
                  Priimtas sprendimas
                </Badge>
              )}
            </div>
            {bodyMarkdown && <MarkdownView markdown={bodyMarkdown} />}
            <AttachmentGallery attachments={attachments} attachedToId={id} />
          </li>
        );
      })}
    </ol>
  );
