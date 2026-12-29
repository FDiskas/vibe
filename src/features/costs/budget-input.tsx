import { useId } from "react";
import { Input } from "@/components/ui/input";
import { useEvolu } from "@/db/evolu";
import { saveSettings, useSettings } from "@/features/settings/setting-store";

/** The same monthly cap warns in Stats and stops paid automatic jobs. */
export const BudgetInput = () => {
  const db = useEvolu();
  const { budget } = useSettings();
  const id = useId();
  return (
    <label htmlFor={id} className="grid gap-1 text-sm">
      Mėnesio biudžetas (€) · 0 – biudžeto nėra
      <Input
        id={id}
        key={budget}
        type="number"
        step="any"
        min="0"
        defaultValue={budget}
        onBlur={({ target }) => {
          if (target.validity.valid) saveSettings(db, { budget: Number(target.value) });
        }}
      />
    </label>
  );
};
