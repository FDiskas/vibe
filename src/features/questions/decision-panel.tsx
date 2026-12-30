import { BanIcon, CheckIcon, ChevronDownIcon } from "lucide-react";
import type { ReactNode } from "react";
import { ActionButton } from "@/components/action-button";
import { DraftNote } from "@/components/draft-note";
import { MarkdownView } from "@/components/markdown/markdown-view";
import { TitledEditor } from "@/components/markdown/titled-editor";
import { Button } from "@/components/ui/button";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { useEvolu } from "@/db/evolu";
import type { Question } from "@/db/rows";
import { answerQuestion } from "@/features/consistency/answer-question";
import { notifyWithUndo } from "@/lib/notify";
import { useDraft } from "@/lib/use-draft";
import { ReasonField } from "./decision-reason";
import { cancelQuestion, isHardToReverse, reopenQuestion } from "./question-store";

export const useCancelQuestion = (question: Question): (() => void) => {
  const db = useEvolu();
  return () => {
    void cancelQuestion(db, question);
    notifyWithUndo("Klausimas atšauktas", () => void reopenQuestion(db, question));
  };
};

export const SuggestedDecision = ({ question }: { readonly question: Question }) => {
  const db = useEvolu();
  const cancel = useCancelQuestion(question);
  const { suggestedCancelReason, suggestedDecisionMarkdown } = question;

  if (suggestedCancelReason) {
    return (
      <div className="grid gap-2 rounded-md border border-dashed p-3">
        <p className="text-xs font-medium text-muted-foreground">Amber siūlo atšaukti klausimą</p>
        <MarkdownView markdown={suggestedCancelReason} />
        <Button variant="outline" className="justify-self-start" onClick={cancel}>
          <BanIcon />
          Atšaukti klausimą
        </Button>
      </div>
    );
  }
  if (!suggestedDecisionMarkdown) return null;
  return (
    <div className="grid gap-2 rounded-md border border-dashed border-primary/50 p-3">
      <p className="text-xs font-medium text-muted-foreground">Siūlomas sprendimas</p>
      <MarkdownView markdown={suggestedDecisionMarkdown} />
      <Button
        variant="outline"
        className="justify-self-start"
        onClick={() =>
          answerQuestion(db, question, {
            markdown: suggestedDecisionMarkdown,
            source: "ai-suggested",
          })
        }
      >
        <CheckIcon />
        Priimti
      </Button>
    </div>
  );
};

interface ManualDecisionProps {
  readonly question: Question;
  /** Other actions of the question, in the same row. */
  readonly children: ReactNode;
}

export const ManualDecision = ({ question, children }: ManualDecisionProps) => {
  const db = useEvolu();
  const current = question.decisionMarkdown ?? "";
  const draft = useDraft(`decision.${question.id}`, current);
  const storedReason = question.adrReason ?? "";
  const reasonDraft = useDraft(`decision-reason.${question.id}`, storedReason);
  const hasReason = isHardToReverse(question);
  const text = draft.text.trim();
  const reason = hasReason ? reasonDraft.text.trim() : storedReason;
  const unchanged = text === current && reason === storedReason ? "Pakeitimų nėra" : null;
  return (
    <Collapsible defaultOpen={draft.isSaved} className="border-t pt-2">
      <div className="-ml-3 flex flex-wrap items-center gap-x-1">
        <CollapsibleTrigger asChild>
          <Button variant="ghost" className="group text-muted-foreground">
            <ChevronDownIcon className="transition-transform group-data-[state=open]:rotate-180" />
            {current ? "Keisti sprendimą" : "Sprendimas ranka"}
          </Button>
        </CollapsibleTrigger>
        {children}
      </div>
      <CollapsibleContent className="grid gap-2 pt-2">
        <TitledEditor label="Sprendimas" value={draft.text} onChange={draft.setText} />
        {hasReason && <ReasonField draft={reasonDraft} />}
        <div className="flex flex-wrap items-center justify-end gap-2">
          <DraftNote draft={draft} />
          <ActionButton
            variant="outline"
            disabledReason={text === "" ? "Įrašykite sprendimą" : unchanged}
            onClick={() => {
              void answerQuestion(db, question, {
                markdown: text,
                source: "manual",
                ...(hasReason && { adrReason: reason || null }),
              });
              draft.clear();
              reasonDraft.clear();
            }}
          >
            <CheckIcon />
            Įrašyti sprendimą
          </ActionButton>
        </div>
      </CollapsibleContent>
    </Collapsible>
  );
};
