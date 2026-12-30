import { ArrowRightIcon, MessagesSquareIcon, SkipForwardIcon } from "lucide-react";
import { useId, useState, type SubmitEvent } from "react";
import { ActionButton } from "@/components/action-button";
import { ChoiceCards, type Choice } from "@/components/choice-cards";
import { MarkdownView } from "@/components/markdown/markdown-view";
import { Button } from "@/components/ui/button";
import { useEvolu } from "@/db/evolu";
import type { Question } from "@/db/rows";
import { JobStatus, useJob } from "@/features/jobs/job-status";
import { cancelQuestion, postponeQuestion } from "@/features/questions/question-store";
import {
  choicesOf,
  optionOfDecision,
  recommendedOption,
  type QuestionChoices,
} from "@/features/questions/question-options";
import { saveAnswer, withUndo } from "@/features/questions/save-answer";
import { Generate } from "@/features/routing/generate";
import { notifyWithUndo } from "@/lib/notify";
import { useDraft } from "@/lib/use-draft";
import { describeImpact, staleAfterChange } from "../impact";
import { OWN_WORDS, OwnWords, ownWordsChoice } from "../own-words";
import { StepFrame } from "../step-frame";
import { useWizard } from "../use-wizard";

const NOT_NEEDED = "not-needed";

const toCards = (question: Question, { options }: QuestionChoices): Choice[] => {
  const current = optionOfDecision({ options }, question.decisionMarkdown);
  const { suggestedCancelReason: reason, postponedAt, decisionMarkdown } = question;
  return [
    ...options.map(({ id, label, tradeOff, recommendation }) => ({
      id,
      label,
      detail: tradeOff,
      recommendation: reason ? null : recommendation,
      isCurrent: id === current?.id,
    })),
    ...(reason || postponedAt
      ? [
          {
            id: NOT_NEEDED,
            label: "Šio klausimo nebereikia",
            detail: "Klausimas bus atšauktas ir į aprašymą nepateks",
            recommendation: reason,
          },
        ]
      : []),
    { ...ownWordsChoice, isCurrent: decisionMarkdown !== null && current === null },
  ];
};

/** What stands selected before the user touches anything. */
const initialChoice = (cards: ReadonlyArray<Choice>): string | null =>
  (cards.find(({ isCurrent }) => isCurrent) ?? cards.find(({ recommendation }) => recommendation))
    ?.id ?? (cards.length === 1 ? OWN_WORDS : null);

export const QuestionStep = ({ question }: { readonly question: Question }) => {
  const db = useEvolu();
  const formId = useId();
  const { rows, facts, isReview, goOn, goToNext, openDiscussion } = useWizard();
  const [chosen, setChosen] = useState<string | null>(null);
  const isDecided = question.status === "resolved";
  const choices = choicesOf(question);
  const cards = toCards(question, choices);
  const written = optionOfDecision(choices, question.decisionMarkdown)
    ? ""
    : (question.decisionMarkdown ?? "");
  const ownWords = useDraft(`decision.${question.id}`, written);
  const suggestion = useJob(rows.jobs, "suggestion", question.id);
  const selected = chosen ?? (ownWords.isSaved ? OWN_WORDS : initialChoice(cards));
  const option = choices.options.find(({ id }) => id === selected);
  const decision = selected === OWN_WORDS ? ownWords.text.trim() : (option?.decision ?? "");
  const isChanged = isDecided && decision !== question.decisionMarkdown;
  const isMissing = selected === null ? "Pasirinkite variantą" : null;
  const isEmpty = selected === OWN_WORDS && decision === "" ? "Įrašykite atsakymą" : null;

  const drop = async (): Promise<void> => {
    const undo = await withUndo(db, question.ideaId, () => cancelQuestion(db, question));
    notifyWithUndo("Klausimas atšauktas", () => void undo());
  };

  const decide = async (): Promise<void> => {
    const undo = await saveAnswer(db, question, {
      markdown: decision,
      source: option ? "ai-suggested" : "manual",
      ...(question.technologyArea && option?.tradeOff && { adrReason: option.tradeOff }),
      isRecommended: option !== undefined && option.id === recommendedOption(choices)?.id,
    });
    if (isDecided) notifyWithUndo("Sprendimas pakeistas", () => void undo());
  };

  const submit = async (event: SubmitEvent<HTMLFormElement>): Promise<void> => {
    event.preventDefault();
    if (isMissing || isEmpty) return;
    if (selected === NOT_NEEDED) await drop();
    else if (!isDecided || isChanged) await decide();
    ownWords.clear();
    // A changed decision can make a later step stale, so the most useful one comes next.
    if (isReview && isDecided && !isChanged && selected !== NOT_NEEDED) goOn();
    else goToNext();
  };

  const postpone = (): void => {
    postponeQuestion(db, question);
    notifyWithUndo("Klausimas praleistas. Grįšime prie jo prieš aprašymą", () =>
      db.update("question", { id: question.id, postponedAt: question.postponedAt }),
    );
  };

  return (
    <StepFrame
      title={question.title}
      kicker={question.postponedAt && !isDecided ? "Praleistas klausimas" : null}
      primary={
        <ActionButton type="submit" form={formId} disabledReason={isMissing ?? isEmpty}>
          {isChanged ? "Pakeisti sprendimą" : "Toliau"}
          <ArrowRightIcon />
        </ActionButton>
      }
      secondary={
        !isDecided && (
          <Button variant="ghost" onClick={postpone}>
            <SkipForwardIcon />
            Praleisti
          </Button>
        )
      }
    >
      {choices.body && <MarkdownView markdown={choices.body} />}
      <form id={formId} onSubmit={submit} className="grid min-w-0 gap-4">
        <ChoiceCards
          isOnly
          legend={question.title}
          choices={cards}
          value={selected}
          onChange={setChosen}
        />
        {selected === OWN_WORDS && <OwnWords draft={ownWords} label="Jūsų atsakymas" />}
      </form>
      {isChanged && (
        <p role="status" className="text-sm text-muted-foreground" data-impact>
          {describeImpact(staleAfterChange(rows.idea, facts))}
        </p>
      )}
      <JobStatus jobs={rows.jobs} kind="suggestion" targetId={question.id} />
      <div className="flex flex-wrap items-start gap-2">
        {recommendedOption(choices) === null && !suggestion.isActive && !isDecided && (
          <Generate
            kind="suggestion"
            ideaId={question.ideaId}
            targetId={question.id}
            label="Pasiūlyti variantus"
            disabledReason={null}
          />
        )}
        <Button variant="link" className="px-0 text-muted-foreground" onClick={openDiscussion}>
          <MessagesSquareIcon />
          Aptarti su Amber
        </Button>
      </div>
    </StepFrame>
  );
};
