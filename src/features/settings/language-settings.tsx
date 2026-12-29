import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useEvolu } from "@/db/evolu";
import { ANSWER_LANGUAGES, saveSettings, useSettings, type AnswerLanguage } from "./setting-store";
import { SettingsBlock } from "./settings-block";

export const LanguageSettings = () => {
  const db = useEvolu();
  const { answerLanguage } = useSettings();
  return (
    <SettingsBlock title="Atsakymų kalba">
      <Select
        value={answerLanguage}
        onValueChange={(language) =>
          saveSettings(db, { answerLanguage: language as AnswerLanguage })
        }
      >
        <SelectTrigger aria-label="Atsakymų kalba" className="w-full">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {Object.entries(ANSWER_LANGUAGES).map(([language, label]) => (
            <SelectItem key={language} value={language}>
              {label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </SettingsBlock>
  );
};
