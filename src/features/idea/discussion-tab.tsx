import { useState } from "react";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { QuestionThread } from "@/features/questions/question-thread";
import { useWizard } from "@/features/wizard/use-wizard";
import { DiscussionSection } from "./discussion-section";

type Topic = "question" | "idea";

/** Talks about the question on the screen first, because that is what the user looked at. */
export const DiscussionTab = ({ onChoose }: { readonly onChoose: () => void }) => {
  const { rows, current } = useWizard();
  const [topic, setTopic] = useState<Topic>("question");
  const question =
    current.stage === "questions"
      ? rows.questions.find(({ id }) => id === current.questionId)
      : undefined;
  if (!question) return <DiscussionSection {...rows} />;
  return (
    <div className="grid min-w-0 gap-4">
      <ToggleGroup
        type="single"
        variant="outline"
        value={topic}
        aria-label="Apie ką kalbame"
        onValueChange={(value) => value && setTopic(value as Topic)}
      >
        <ToggleGroupItem value="question">Šis klausimas</ToggleGroupItem>
        <ToggleGroupItem value="idea">Visa idėja</ToggleGroupItem>
      </ToggleGroup>
      {topic === "question" ? (
        <QuestionThread
          key={question.id}
          question={question}
          jobs={rows.jobs}
          attachments={rows.attachments}
          onChoose={onChoose}
        />
      ) : (
        <DiscussionSection {...rows} />
      )}
    </div>
  );
};
