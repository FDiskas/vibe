import { ChoiceCards } from "@/components/choice-cards";
import { AUTOMATION_LEVELS, LEVEL_TEXTS, RECOMMENDED_LEVEL, type AutomationLevel } from "./level";

const isLevel = (value: string): value is AutomationLevel =>
  AUTOMATION_LEVELS.some((level) => level === value);

interface LevelChoiceProps {
  readonly value: AutomationLevel;
  readonly onChange: (level: AutomationLevel) => void;
}

export const LevelChoice = ({ value, onChange }: LevelChoiceProps) => (
  <ChoiceCards
    legend="Kiek Amber daro pati"
    choices={(["standard", "full", "off"] as const).map((level) => ({
      id: level,
      ...LEVEL_TEXTS[level],
      recommendation:
        level === RECOMMENDED_LEVEL ? "jums lieka tik pasirinkimai, o ne mygtukai" : null,
    }))}
    value={value}
    onChange={(id) => isLevel(id) && onChange(id)}
  />
);
