import { CheckIcon } from "lucide-react";
import { useState } from "react";
import { ChoiceCards } from "@/components/choice-cards";
import { Button } from "@/components/ui/button";
import { useEvolu } from "@/db/evolu";
import { useAllRows } from "@/db/queries";
import { saveSettings, useAiSetup, useSettings } from "@/features/settings/setting-store";
import { LevelChoice } from "./level-choice";
import {
  automationPlanOf,
  RECOMMENDED_BUDGET,
  RECOMMENDED_LEVEL,
  type AutomationLevel,
} from "./level";

/** Euros for a month. */
const BUDGETS = [2, RECOMMENDED_BUDGET, 15];

/** True also while there is nothing to ask about: no idea yet, or no AI that could cost. */
export const useIsAutomationAsked = (): boolean => {
  const { isBudgetAsked, automationLevel, budget, paidAutomation } = useSettings();
  const hasIdeas = useAllRows("idea").length > 0;
  const hasAi = useAiSetup() !== null;
  const isAnswered = isBudgetAsked || automationLevel !== null || Boolean(paidAutomation && budget);
  return isAnswered || !hasIdeas || !hasAi;
};

/**
 * Asks once, after the first idea exists, and blocks nothing. Until the answer Amber works at the
 * recommended level, and the text says so with the cap.
 */
export const AutomationQuestion = () => {
  const db = useEvolu();
  const isAsked = useIsAutomationAsked();
  const { cap } = automationPlanOf(useSettings());
  const [level, setLevel] = useState<AutomationLevel>(RECOMMENDED_LEVEL);
  const [budget, setBudget] = useState(RECOMMENDED_BUDGET);
  if (isAsked) return null;
  return (
    <section
      aria-labelledby="automation-question"
      data-automation-question
      className="grid min-w-0 gap-3 rounded-lg border bg-muted/40 p-4 text-left"
    >
      <div className="grid gap-1">
        <h3 id="automation-question" className="text-base font-semibold">
          Kiek Amber gali išleisti per mėnesį?
        </h3>
        <p className="text-sm text-pretty text-muted-foreground">
          {cap > 0
            ? `Kol neatsakėte, ji dirba pati ir neišleis daugiau nei ${cap} € per mėnesį.`
            : "Kol neatsakėte, ji pati daro tik nemokamus darbus."}
        </p>
      </div>
      <ChoiceCards
        legend="Mėnesio DI biudžetas"
        choices={BUDGETS.map((euros) => ({
          id: String(euros),
          label: `${euros} € per mėnesį`,
          recommendation: euros === RECOMMENDED_BUDGET ? "užtenka kelioms idėjoms" : null,
        }))}
        value={String(budget)}
        onChange={(id) => setBudget(Number(id))}
      />
      <LevelChoice value={level} onChange={setLevel} />
      <div className="flex flex-wrap justify-end gap-2">
        <Button variant="ghost" onClick={() => saveSettings(db, { isBudgetAsked: true })}>
          Vėliau
        </Button>
        <Button
          variant="outline"
          onClick={() => saveSettings(db, { isBudgetAsked: true, automationLevel: level, budget })}
        >
          <CheckIcon />
          Išsaugoti
        </Button>
      </div>
    </section>
  );
};
