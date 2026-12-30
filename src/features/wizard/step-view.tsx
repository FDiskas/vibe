import type { ReactNode } from "react";
import { AnalysisStep } from "./steps/analysis-step";
import { BuildStep } from "./steps/build-step";
import { ConflictStep } from "./steps/conflict-step";
import { DescriptionStep } from "./steps/description-step";
import { DoneStep } from "./steps/done-step";
import { ExportStep } from "./steps/export-step";
import { QuestionStep } from "./steps/question-step";
import { SearchStep } from "./steps/search-step";
import { useWizard } from "./use-wizard";

/** One step at a time. The keys give each question and each contradiction its own choice. */
export const StepView = (): ReactNode => {
  const { rows, current } = useWizard();
  switch (current.stage) {
    case "questions": {
      const question = rows.questions.find(({ id }) => id === current.questionId);
      return question ? <QuestionStep key={question.id} question={question} /> : <SearchStep />;
    }
    case "conflicts": {
      const conflict = rows.conflicts.find(({ id }) => id === current.conflictId);
      return conflict && <ConflictStep key={conflict.id} conflict={conflict} />;
    }
    case "description":
      return <DescriptionStep />;
    case "analysis":
      return <AnalysisStep />;
    case "export":
      return <ExportStep />;
    case "build":
      return <BuildStep />;
    case "done":
      return <DoneStep />;
  }
};
