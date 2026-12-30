import { RotateCcwIcon } from "lucide-react";
import { Disclosure } from "@/components/disclosure";
import { InlineMarkdown } from "@/components/markdown/inline-markdown";
import { MarkdownView } from "@/components/markdown/markdown-view";
import { Button } from "@/components/ui/button";
import { useEvolu } from "@/db/evolu";
import { useIdeaQuestionComments } from "@/db/queries";
import type { Question } from "@/db/rows";
import { CommentThread } from "@/features/comments/comment-thread";
import { ConflictHistory } from "@/features/consistency/conflict-history";
import { groupConflicts } from "@/features/consistency/open-conflicts";
import { questionRole } from "@/features/questions/meta-question";
import { sortQuestions } from "@/features/questions/question-flow";
import { reopenQuestion } from "@/features/questions/question-store";
import { withUndo } from "@/features/questions/save-answer";
import { notifyWithUndo } from "@/lib/notify";
import type { IdeaScreenRows } from "./use-idea-rows";

const ClosedQuestion = ({ question }: { readonly question: Question }) => {
  const db = useEvolu();
  const reopen = async (): Promise<void> => {
    const undo = await withUndo(db, question.ideaId, () => reopenQuestion(db, question));
    notifyWithUndo("Klausimas vėl atviras", () => void undo());
  };
  return (
    <li className="flex flex-wrap items-center gap-x-2 py-1 text-sm">
      <div className="min-w-40 flex-1 [overflow-wrap:anywhere]">
        <InlineMarkdown markdown={question.title} />
        {question.decisionMarkdown && (
          <MarkdownView markdown={question.decisionMarkdown} className="text-muted-foreground" />
        )}
      </div>
      <Button variant="ghost" onClick={reopen}>
        <RotateCcwIcon />
        Atverti iš naujo
      </Button>
    </li>
  );
};

/** Everything that led to the decisions: the question as it was asked, and every message. */
export const IdeaHistory = ({ rows }: { readonly rows: IdeaScreenRows }) => {
  const { idea, questions, glossary, conflicts, attachments } = rows;
  const comments = Map.groupBy(useIdeaQuestionComments(idea.id), ({ questionId }) => questionId);
  const sorted = sortQuestions(questions);
  const closed = sorted.filter(
    (question) =>
      question.status === "cancelled" ||
      (question.status === "resolved" && questionRole(question) === "resolution"),
  );
  const talked = sorted.filter(
    ({ id, status, bodyMarkdown }) =>
      status === "resolved" && (bodyMarkdown !== "" || comments.has(id)),
  );
  const settled = groupConflicts(conflicts, questions).closed;
  if (closed.length + talked.length + settled.length === 0) return null;
  return (
    <Disclosure title="Istorija" data-fold="history">
      <div className="grid min-w-0 gap-1 pl-6">
        {talked.length > 0 && (
          <Disclosure title={`Pradiniai klausimai ir atsakymai (${talked.length})`}>
            <div className="grid min-w-0 pl-6">
              {talked.map(({ id, title, bodyMarkdown }) => (
                <Disclosure key={id} title={<InlineMarkdown markdown={title} />}>
                  <div className="grid min-w-0 gap-3 pb-3">
                    {bodyMarkdown && <MarkdownView markdown={bodyMarkdown} />}
                    <CommentThread comments={comments.get(id) ?? []} attachments={attachments} />
                  </div>
                </Disclosure>
              ))}
            </div>
          </Disclosure>
        )}
        <ConflictHistory conflicts={settled} rows={{ questions, glossary }} />
        {closed.length > 0 && (
          <Disclosure title={`Atšaukti klausimai (${closed.length})`}>
            <ul className="divide-y">
              {closed.map((question) => (
                <ClosedQuestion key={question.id} question={question} />
              ))}
            </ul>
          </Disclosure>
        )}
      </div>
    </Disclosure>
  );
};
