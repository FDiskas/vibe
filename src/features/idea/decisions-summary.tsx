import { PencilIcon } from "lucide-react";
import { InlineMarkdown } from "@/components/markdown/inline-markdown";
import { MarkdownView } from "@/components/markdown/markdown-view";
import { Button } from "@/components/ui/button";
import type { Question } from "@/db/rows";
import { ConflictMark, isInConflict } from "@/features/consistency/conflict-mark";
import { questionSource } from "@/features/consistency/conflict-source";
import { DecisionCard } from "@/features/questions/decision-card";
import { questionRole } from "@/features/questions/meta-question";
import { MetaQuestionNote } from "@/features/questions/meta-question-note";
import { sortQuestions } from "@/features/questions/question-flow";
import { useWizard } from "@/features/wizard/use-wizard";
import type { WizardStep } from "@/features/wizard/wizard-step";
import { SectionBlock } from "./section-block";

/** A question about the work itself. Its answer reaches no text until the user confirms it. */
const OtherQuestion = ({
  question,
  onAnswer,
}: {
  readonly question: Question;
  readonly onAnswer: () => void;
}) => {
  const role = questionRole(question);
  if (role === "product") return null;
  return (
    <li data-question-role={role} className="grid min-w-0 gap-1 pt-3 text-sm">
      <p className="px-4 font-medium [overflow-wrap:anywhere]">
        <InlineMarkdown markdown={question.title} />
      </p>
      {question.decisionMarkdown ? (
        <MarkdownView markdown={question.decisionMarkdown} className="px-4" />
      ) : (
        <Button variant="ghost" className="ml-1 justify-self-start" onClick={onAnswer}>
          <PencilIcon />
          Atsakyti
        </Button>
      )}
      <MetaQuestionNote question={question} role={role} />
    </li>
  );
};

interface DecisionsSummaryProps {
  /** Opens a step in the wizard, where every decision is made and changed. */
  readonly onOpenStep: (step: WizardStep) => void;
}

export const DecisionsSummary = ({ onOpenStep }: DecisionsSummaryProps) => {
  const { rows, facts } = useWizard();
  const sorted = sortQuestions(rows.questions);
  const decided = sorted.filter(
    (question) => question.status === "resolved" && questionRole(question) === "product",
  );
  const others = sorted.filter((question) => {
    const role = questionRole(question);
    const isLive = question.status === "open" || question.status === "resolved";
    return isLive && (role === "meta" || role === "mismatched");
  });
  const markOf = ({ id }: Question) => {
    const source = questionSource(id);
    const conflict = facts.conflicts.find((each) => isInConflict([each], source));
    return (
      conflict && (
        <ConflictMark
          label="Prieštarauja"
          onOpen={() => onOpenStep({ stage: "conflicts", conflictId: conflict.id })}
        />
      )
    );
  };
  return (
    <SectionBlock title="Sprendimai">
      {decided.length === 0 ? (
        <p className="text-sm text-muted-foreground">Sprendimai atsiras čia, kai atsakysite.</p>
      ) : (
        <ul className="divide-y rounded-lg border">
          {decided.map((question) => (
            <DecisionCard
              key={question.id}
              question={question}
              onChange={() => onOpenStep({ stage: "questions", questionId: question.id })}
              mark={markOf(question)}
            />
          ))}
        </ul>
      )}
      {others.length > 0 && (
        <ul aria-label="Klausimai ne apie produktą" className="divide-y rounded-lg border">
          {others.map((question) => (
            <OtherQuestion
              key={question.id}
              question={question}
              onAnswer={() => onOpenStep({ stage: "questions", questionId: question.id })}
            />
          ))}
        </ul>
      )}
    </SectionBlock>
  );
};
