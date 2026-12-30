import { BanIcon, CheckIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useEvolu } from "@/db/evolu";
import type { Question } from "@/db/rows";
import { notifyWithUndo } from "@/lib/notify";
import type { QuestionRole } from "./meta-question";
import { cancelMetaQuestion, restoreMetaQuestion, setDecisionRole } from "./question-store";

const EXPLANATIONS: Record<Exclude<QuestionRole, "product">, string> = {
  meta: "Klausimas yra apie darbo eigą, o ne apie produktą. Jo atsakymas nenaudojamas prieštaravimų patikrai, tiksliam aprašymui ir eksportui.",
  mismatched:
    "Sprendimas neatsako į šį klausimą, todėl kol kas nenaudojamas prieštaravimų patikrai, tiksliam aprašymui ir eksportui. Jei sprendimas teisingas, patvirtinkite jį.",
  resolution:
    "Atsakymas įrašytas į sprendimus, kurie prieštaravo vienas kitam, todėl atskirai nenaudojamas.",
};

interface MetaQuestionNoteProps {
  readonly question: Question;
  readonly role: Exclude<QuestionRole, "product">;
}

/** Stays visible while the question is closed, so one press is enough. */
export const MetaQuestionNote = ({ question, role }: MetaQuestionNoteProps) => {
  const db = useEvolu();
  const { id, decisionRole } = question;
  const cancel = (): void => {
    cancelMetaQuestion(db, id);
    notifyWithUndo("Klausimas atšauktas", () => restoreMetaQuestion(db, question));
  };
  const confirm = (): void => {
    setDecisionRole(db, id, "product");
    notifyWithUndo("Sprendimas patvirtintas", () => setDecisionRole(db, id, decisionRole));
  };
  return (
    <div className="grid min-w-0 gap-1 px-4 pb-3">
      <p className="text-sm text-muted-foreground">{EXPLANATIONS[role]}</p>
      {role !== "resolution" && (
        <div className="flex flex-wrap gap-2">
          {role === "mismatched" && (
            <Button variant="outline" onClick={confirm}>
              <CheckIcon />
              Sprendimas teisingas
            </Button>
          )}
          <Button variant="outline" onClick={cancel}>
            <BanIcon />
            Atšaukti šį klausimą
          </Button>
        </div>
      )}
    </div>
  );
};
