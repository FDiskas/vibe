import { Button } from "@/components/ui/button";
import { useEvolu } from "@/db/evolu";
import { useAllRows } from "@/db/queries";
import { BudgetInput } from "@/features/costs/budget-input";
import { BudgetUse } from "@/features/costs/budget-use";
import { costOfJobs } from "@/features/costs/ledger";
import { useExchangeRate } from "@/features/costs/use-exchange-rate";
import { useIsPriceUnknown } from "@/features/routing/use-price-unknown";
import { SettingsBlock } from "@/features/settings/settings-block";
import { openPrices } from "@/features/settings/settings-link";
import { saveSettings, useSettings } from "@/features/settings/setting-store";
import { plural } from "@/lib/plural";
import { LevelChoice } from "./level-choice";
import { automationPlanOf } from "./level";

const JOBS = { one: "darbo", few: "darbų", other: "darbų" };

/** Tells that the sum is too small, and leads to the place where a price can be added. */
const UnknownCosts = () => {
  const { eurPerUsd } = useExchangeRate();
  const { unknown } = costOfJobs(useAllRows("jobLog"), eurPerUsd);
  const isPriceUnknown = useIsPriceUnknown();
  if (!isPriceUnknown && unknown === 0) return null;
  return (
    <div role="note" className="grid justify-items-start gap-2 rounded-md border p-3 text-sm">
      <p>
        {isPriceUnknown
          ? "Pasirinkto modelio kaina nežinoma, todėl mokami darbai patys nepasileidžia."
          : `Suma nepilna: ${plural(unknown, JOBS)} kaina nežinoma. Naujų darbų kaina jau žinoma.`}
      </p>
      <Button variant="outline" onClick={openPrices}>
        {isPriceUnknown ? "Įrašyti kainą" : "Peržiūrėti kainas"}
      </Button>
    </div>
  );
};

export const AutomationSettings = () => {
  const db = useEvolu();
  const { level, cap } = automationPlanOf(useSettings());
  return (
    <SettingsBlock
      title="Automatika ir biudžetas"
      info="Biudžetas riboja tik tai, ką Amber paleidžia pati. Kai jis baigiasi, automatika sustoja, o mygtukai su kaina lieka."
    >
      <LevelChoice
        value={level}
        onChange={(automationLevel) =>
          saveSettings(db, { automationLevel, budget: cap, isBudgetAsked: true })
        }
      />
      <BudgetInput />
      <BudgetUse />
      <UnknownCosts />
    </SettingsBlock>
  );
};
