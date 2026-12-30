import { useId } from "react";
import { ChoiceCards } from "@/components/choice-cards";
import { Disclosure } from "@/components/disclosure";
import { MarkdownView } from "@/components/markdown/markdown-view";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import type { TechnologyItem } from "@/db/rows";
import { TECHNOLOGY_AREA_LABELS } from "@/shared/statuses";
import { alternativesOf } from "./technology-options";
import { NOT_NEEDED, OWN_CHOICE, RECOMMENDED, type TechnologyPick } from "./technology-pick";

interface TechnologyChoiceProps {
  readonly item: TechnologyItem;
  readonly pick: TechnologyPick;
  readonly onPick: (pick: TechnologyPick) => void;
}

/** One area with its recommended technology and the real alternatives, all as equal cards. */
export const TechnologyChoice = ({ item, pick, onPick }: TechnologyChoiceProps) => {
  const textId = useId();
  const area = TECHNOLOGY_AREA_LABELS[item.area];
  return (
    <section
      aria-label={area}
      data-technology-area={item.area}
      className="grid min-w-0 gap-2 border-t pt-4"
    >
      <h4 className="text-base font-semibold">{area}</h4>
      <ChoiceCards
        legend={area}
        choices={[
          { id: RECOMMENDED, label: item.choice, recommendation: item.reason },
          ...alternativesOf(item).map(({ name, tradeOff }) => ({
            id: name,
            label: name,
            detail: tradeOff,
          })),
          { id: OWN_CHOICE, label: "Kitaip", detail: "Įrašysiu savo pasirinkimą" },
          { id: NOT_NEEDED, label: "Nereikia", detail: "Šios dalies produktui nereikės" },
        ]}
        value={pick.id}
        onChange={(id) => onPick({ ...pick, id })}
      />
      {pick.id === OWN_CHOICE && (
        <div className="grid gap-2">
          <Label htmlFor={textId}>Jūsų pasirinkimas</Label>
          <Textarea
            id={textId}
            autoFocus
            value={pick.text}
            onChange={({ target }) => onPick({ ...pick, text: target.value })}
          />
        </div>
      )}
      {item.sourcesMarkdown && (
        <Disclosure title="Šaltiniai">
          <MarkdownView markdown={item.sourcesMarkdown} />
        </Disclosure>
      )}
    </section>
  );
};
