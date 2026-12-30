import { CheckIcon, ListIcon } from "lucide-react";
import { useState, type ReactNode } from "react";
import { cn } from "cn";
import { UnlinkedMarkdown } from "@/components/markdown/inline-markdown";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { useAllRows } from "@/db/queries";
import type { IdeaId } from "@/db/schema";
import { describeQuestionProgress, stageMarks, usualQuestionRange } from "./progress";
import { answeredQuestions } from "./question-path";
import { useWizard } from "./use-wizard";
import { STAGE_LABELS, stepKey, type WizardStep } from "./wizard-step";

/** What this user's own ready ideas needed. Nothing else can defend a number. */
const useUsualRange = (ideaId: IdeaId) => {
  const questions = useAllRows("question");
  const finished = new Set(
    useAllRows("idea")
      .filter(({ id, status }) => id !== ideaId && (status === "ready" || status === "done"))
      .map(({ id }) => id),
  );
  const byIdea = Map.groupBy(
    questions.filter(({ ideaId: owner }) => finished.has(owner)),
    ({ ideaId: owner }) => owner,
  );
  return usualQuestionRange([...byIdea.values()].map((own) => answeredQuestions(own).length));
};

const useStepName = () => {
  const { rows, facts } = useWizard();
  return (step: WizardStep): ReactNode => {
    if (step.stage !== "questions") return STAGE_LABELS[step.stage];
    const question = rows.questions.find(({ id }) => id === step.questionId);
    const number = facts.answered.findIndex(({ id }) => id === step.questionId) + 1;
    if (!question) return "Kitas klausimas";
    return (
      <>
        {number > 0 && `${number}. `}
        <UnlinkedMarkdown markdown={question.title} />
      </>
    );
  };
};

const StepList = () => {
  const { path, current, goTo } = useWizard();
  const [isOpen, setIsOpen] = useState(false);
  const nameOf = useStepName();
  if (path.length < 2) return null;
  return (
    <Popover open={isOpen} onOpenChange={setIsOpen}>
      <PopoverTrigger asChild>
        <Button variant="ghost" className="shrink-0 px-2">
          <ListIcon />
          Žingsniai
        </Button>
      </PopoverTrigger>
      <PopoverContent
        align="end"
        className="max-h-[60dvh] w-80 max-w-[calc(100vw-2rem)] overflow-y-auto p-1"
      >
        <ol aria-label="Žingsniai">
          {path.map((step, index) => {
            const isCurrent = stepKey(step) === stepKey(current);
            const isDone = index < path.length - 1;
            return (
              <li key={stepKey(step)}>
                <Button
                  variant="ghost"
                  aria-current={isCurrent ? "step" : undefined}
                  className={cn(
                    "h-auto min-h-11 w-full justify-start px-2 text-left whitespace-normal",
                    isCurrent && "bg-accent",
                  )}
                  onClick={() => {
                    goTo(step);
                    setIsOpen(false);
                  }}
                >
                  <CheckIcon
                    className={isDone ? "text-primary" : "invisible"}
                    aria-label={isDone ? "Atlikta" : undefined}
                  />
                  <span className="min-w-0 flex-1 [overflow-wrap:anywhere]">{nameOf(step)}</span>
                </Button>
              </li>
            );
          })}
        </ol>
      </PopoverContent>
    </Popover>
  );
};

/** Where the user is, without a total that the app cannot defend. */
export const WizardProgress = () => {
  const { rows, facts, current, next } = useWizard();
  const usual = useUsualRange(rows.idea.id);
  const marks = stageMarks(next, facts.conflicts.length > 0);
  const position = marks.findIndex(({ stage }) => stage === current.stage);
  const label =
    current.stage === "questions"
      ? describeQuestionProgress({ questionId: current.questionId, facts, usual })
      : STAGE_LABELS[current.stage];
  return (
    <div className="flex items-center gap-2 border-b px-4 py-1 sm:px-6">
      <div className="grid min-w-0 flex-1 gap-1.5">
        <p className="text-sm tabular-nums">
          <span className="font-medium" data-wizard-progress>
            {label}
          </span>
          {current.stage === "questions" && (
            <span className="text-muted-foreground"> · etapas „{STAGE_LABELS.questions}“</span>
          )}
        </p>
        <div
          role="img"
          aria-label={`Etapas ${position + 1} iš ${marks.length}: ${STAGE_LABELS[current.stage]}`}
          className="flex gap-1"
        >
          {marks.map(({ stage, state }) => (
            <span
              key={stage}
              className={cn(
                "h-1.5 flex-1 rounded-full",
                state === "ahead" ? "bg-muted-foreground/25" : "bg-primary",
                stage === current.stage && "outline-2 outline-offset-1 outline-primary",
              )}
            />
          ))}
        </div>
      </div>
      <StepList />
    </div>
  );
};
