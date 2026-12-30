import { CheckIcon, XIcon } from "lucide-react";
import { InlineMarkdown } from "@/components/markdown/inline-markdown";
import { MarkdownView } from "@/components/markdown/markdown-view";
import { Button } from "@/components/ui/button";
import { useEvolu } from "@/db/evolu";
import type { Idea, Question } from "@/db/rows";
import { saveIdeaState } from "@/features/board/idea-store";
import { notifyWithUndo } from "@/lib/notify";
import {
  acceptSuggestedQuestion,
  rejectSuggestedQuestion,
  restoreSuggestedQuestion,
} from "./question-store";

interface SuggestedQuestionsProps {
  readonly idea: Idea;
  /** The questions that wait for an answer to "ask this or not". */
  readonly questions: ReadonlyArray<Question>;
  readonly onAccepted: () => void;
}

/** The analysis only suggests. The idea goes back to its questions when the user accepts one. */
export const SuggestedQuestions = ({ idea, questions, onAccepted }: SuggestedQuestionsProps) => {
  const db = useEvolu();
  const accept = async (question: Question): Promise<void> => {
    await acceptSuggestedQuestion(db, question);
    onAccepted();
    notifyWithUndo("Klausimas pridėtas, idėja grąžinta į „Klausimai“", () => {
      restoreSuggestedQuestion(db, question);
      saveIdeaState(db, idea.id, idea);
    });
  };
  const reject = (question: Question): void => {
    rejectSuggestedQuestion(db, question);
    notifyWithUndo("Klausimas atmestas", () => restoreSuggestedQuestion(db, question));
  };
  return (
    <ul className="divide-y rounded-lg border">
      {questions.map((question) => (
        <li
          key={question.id}
          data-question-status="suggested"
          className="grid min-w-0 gap-2 px-4 py-3"
        >
          <p className="text-sm font-medium [overflow-wrap:anywhere]">
            <InlineMarkdown markdown={question.title} />
          </p>
          {question.bodyMarkdown && <MarkdownView markdown={question.bodyMarkdown} />}
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" onClick={() => void accept(question)}>
              <CheckIcon />
              Priimti klausimą
            </Button>
            <Button variant="ghost" onClick={() => reject(question)}>
              <XIcon />
              Atmesti
            </Button>
          </div>
        </li>
      ))}
    </ul>
  );
};
