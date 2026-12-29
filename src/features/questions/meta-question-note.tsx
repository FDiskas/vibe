import { BanIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useEvolu } from "@/db/evolu";
import type { Question } from "@/db/rows";
import { notifyWithUndo } from "@/lib/notify";
import { cancelMetaQuestion, restoreMetaQuestion } from "./question-store";

/** Stays visible while the question is closed, so one press is enough. */
export const MetaQuestionNote = ({ question }: { readonly question: Question }) => {
  const db = useEvolu();
  const cancel = (): void => {
    cancelMetaQuestion(db, question.id);
    notifyWithUndo("Klausimas atšauktas", () => restoreMetaQuestion(db, question));
  };
  return (
    <div className="grid min-w-0 gap-1 px-4 pb-3">
      <p className="text-sm text-muted-foreground">
        Klausimas yra apie darbo eigą, o ne apie produktą. Jo atsakymas nenaudojamas prieštaravimų
        patikrai, tiksliam aprašymui ir eksportui.
      </p>
      <Button variant="outline" className="justify-self-start" onClick={cancel}>
        <BanIcon />
        Atšaukti šį klausimą
      </Button>
    </div>
  );
};
