import { useId } from "react";
import { Input } from "@/components/ui/input";
import { useEvolu } from "@/db/evolu";
import { automationPlanOf } from "@/features/automation/level";
import { saveSettings, useSettings } from "@/features/settings/setting-store";

/** The monthly cap of everything that Amber starts by itself. */
export const BudgetInput = () => {
  const db = useEvolu();
  const { level, cap } = automationPlanOf(useSettings());
  const id = useId();
  return (
    <label htmlFor={id} className="grid gap-1 text-sm">
      Mėnesio biudžetas (€) · 0 – tik nemokami darbai
      <Input
        id={id}
        key={cap}
        type="number"
        inputMode="decimal"
        step="any"
        min="0"
        required
        defaultValue={cap}
        onBlur={({ target }) => {
          const budget = Number(target.value);
          if (!target.validity.valid || budget === cap) return;
          saveSettings(db, { budget, automationLevel: level, isBudgetAsked: true });
        }}
      />
    </label>
  );
};
