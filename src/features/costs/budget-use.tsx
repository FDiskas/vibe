import { automationPlanOf } from "@/features/automation/level";
import { useSpentThisMonth } from "@/features/automation/use-automation-pause";
import { useSettings } from "@/features/settings/setting-store";
import { describeSpent } from "./rounded-price";

const BUDGET_WARNING_SHARE = 0.8;

export const BudgetUse = () => {
  const { cap } = automationPlanOf(useSettings());
  const spent = useSpentThisMonth();
  return (
    <div className="grid gap-1 text-sm tabular-nums">
      {cap > 0 && (
        <progress
          aria-label="Išnaudota mėnesio biudžeto"
          className="h-2 w-full appearance-none overflow-hidden rounded-full bg-muted [&::-moz-progress-bar]:bg-primary [&::-webkit-progress-bar]:bg-muted [&::-webkit-progress-value]:bg-primary"
          max={cap}
          value={spent}
        />
      )}
      <p>
        Šį mėnesį išleista {describeSpent(spent)}
        {cap > 0 && ` iš ${cap.toLocaleString("lt-LT")} €`}
      </p>
      {cap > 0 && spent >= BUDGET_WARNING_SHARE * cap && (
        <p role="alert" className="rounded-md bg-warning p-2 text-warning-foreground">
          Išnaudota {Math.round((100 * spent) / cap)} % mėnesio biudžeto. Sumą galite pakeisti čia
          pat.
        </p>
      )}
    </div>
  );
};
