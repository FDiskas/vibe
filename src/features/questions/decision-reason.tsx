import { useId } from "react";
import { Badge } from "@/components/ui/badge";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import type { Question } from "@/db/rows";
import type { Draft } from "@/lib/use-draft";
import { TECHNOLOGY_AREA_LABELS } from "@/shared/statuses";
import { isHardToReverse } from "./question-store";

/** Tells a technology decision from a product one, and marks what is hard to change later. */
export const DecisionMarks = ({ question }: { readonly question: Question }) => (
  <>
    {question.technologyArea && <Badge variant="outline">Technologija</Badge>}
    {question.status === "resolved" && isHardToReverse(question) && (
      <Badge variant="secondary">ADR</Badge>
    )}
  </>
);

export const DecisionReason = ({ question }: { readonly question: Question }) => {
  const { title, technologyArea, adrReason } = question;
  if (!adrReason) return null;
  const area = technologyArea && TECHNOLOGY_AREA_LABELS[technologyArea];
  return (
    <p className="text-sm text-muted-foreground [overflow-wrap:anywhere]">
      {area && area !== title && `${area}. `}
      Priežastis: {adrReason}
    </p>
  );
};

export const ReasonField = ({ draft }: { readonly draft: Draft }) => {
  const id = useId();
  return (
    <div className="grid gap-2">
      <Label htmlFor={id}>Priežastis (ADR)</Label>
      <Textarea id={id} value={draft.text} onChange={({ target }) => draft.setText(target.value)} />
    </div>
  );
};
