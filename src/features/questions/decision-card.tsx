import { EyeIcon, PencilIcon, RotateCcwIcon } from "lucide-react";
import type { ReactNode } from "react";
import { InlineMarkdown } from "@/components/markdown/inline-markdown";
import { MarkdownView } from "@/components/markdown/markdown-view";
import { Button } from "@/components/ui/button";
import { useEvolu } from "@/db/evolu";
import type { Question } from "@/db/rows";
import { notifyWithUndo } from "@/lib/notify";
import { optionOfDecision, parseStoredOptions } from "./question-options";
import { reopenQuestion, setNeedsReview } from "./question-store";
import { withUndo } from "./save-answer";

/** Why this decision holds: the reason that is stored with it, or the trade-off of the option. */
const reasonOf = (question: Question): string | null => {
  const stored = parseStoredOptions(question);
  const { adrReason, decisionMarkdown } = question;
  if (adrReason) return adrReason;
  if (!stored) return null;
  const options = stored.options.map((option) => ({ ...option, id: "", recommendation: null }));
  const chosen = optionOfDecision({ options }, decisionMarkdown);
  if (!chosen) return null;
  return (chosen.label === stored.recommended && stored.why) || chosen.tradeOff || null;
};

interface DecisionCardProps {
  readonly question: Question;
  readonly onChange: () => void;
  /** Shown when the decision contradicts another one. */
  readonly mark?: ReactNode;
}

/** One decision, told once: what, why, and the two things that the user can do about it. */
export const DecisionCard = ({ question, onChange, mark }: DecisionCardProps) => {
  const db = useEvolu();
  const { id, title, decisionMarkdown, isRecommendationAccepted, needsReview } = question;
  const reason = reasonOf(question);
  const reopen = async (): Promise<void> => {
    const undo = await withUndo(db, question.ideaId, () => reopenQuestion(db, question));
    notifyWithUndo("Klausimas vėl atviras", () => void undo());
  };
  return (
    <li data-decision={id} className="grid min-w-0 gap-1 px-4 py-3 text-sm">
      <p className="text-muted-foreground [overflow-wrap:anywhere]">
        <InlineMarkdown markdown={title} />
      </p>
      <MarkdownView markdown={decisionMarkdown ?? ""} className="font-medium" />
      {reason && (
        <p className="text-muted-foreground [overflow-wrap:anywhere]">
          Priežastis: <InlineMarkdown markdown={reason} />
        </p>
      )}
      {isRecommendationAccepted ? (
        <p className="text-xs text-muted-foreground">Priimta rekomendacija, nieko nekeičiant</p>
      ) : null}
      <div className="-ml-3 flex flex-wrap items-center">
        <Button variant="ghost" onClick={onChange}>
          <PencilIcon />
          Keisti
        </Button>
        <Button variant="ghost" className="text-muted-foreground" onClick={reopen}>
          <RotateCcwIcon />
          Atverti iš naujo
        </Button>
        {needsReview ? (
          <Button variant="ghost" onClick={() => setNeedsReview(db, id, false)}>
            <EyeIcon />
            Peržiūrėjau
          </Button>
        ) : null}
        {mark}
      </div>
    </li>
  );
};
