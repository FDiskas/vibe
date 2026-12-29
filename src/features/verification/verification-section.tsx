import { CopyIcon, ListChecksIcon, PlusIcon } from "lucide-react";
import { useState } from "react";
import { ActionButton } from "@/components/action-button";
import { CopyButton } from "@/components/copy-button";
import { EmptyState } from "@/components/empty-state";
import { InfoTip } from "@/components/info-tip";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { useEvolu } from "@/db/evolu";
import type { Attachment, GlossaryTerm, Idea, Question, VerificationItem } from "@/db/rows";
import { ImportDialog } from "./import-dialog";
import { ItemForm } from "./item-form";
import {
  buildCombinedFixPrompt,
  buildTestingPrompt,
  sortVerificationItems,
  waitingItems,
} from "./prompts";
import { VerificationItemCard } from "./verification-item";
import { addVerificationItem } from "./verification-store";

interface VerificationSectionProps {
  readonly idea: Idea;
  readonly items: ReadonlyArray<VerificationItem>;
  readonly questions: ReadonlyArray<Question>;
  readonly glossary: ReadonlyArray<GlossaryTerm>;
  readonly attachments: ReadonlyArray<Attachment>;
}

export const VerificationSection = ({
  idea,
  items,
  questions,
  glossary,
  attachments,
}: VerificationSectionProps) => {
  const db = useEvolu();
  const [isAdding, setIsAdding] = useState(false);
  const [isDoneHidden, setIsDoneHidden] = useState(false);
  const doneCount = items.filter(({ status }) => status === "done").length;
  const waitingCount = waitingItems(items).length;
  const visible = sortVerificationItems(items).filter(
    ({ status }) => !(isDoneHidden && status === "done"),
  );
  return (
    <div className="grid min-w-0 gap-4">
      <div className="flex flex-wrap items-center gap-2">
        <Button variant="outline" onClick={() => setIsAdding(true)}>
          <PlusIcon />
          Pridėti punktą
        </Button>
        <ImportDialog ideaId={idea.id} items={items} />
        <div className="flex flex-wrap items-center gap-2">
          {idea.implementationUrl ? (
            <CopyButton
              variant="outline"
              text={buildTestingPrompt({ idea, questions, glossary }, idea.implementationUrl)}
              label="Kopijuoti testavimo užklausą"
            />
          ) : (
            <ActionButton
              variant="outline"
              disabledReason="Pirma įrašykite nuorodą skiltyje „Įgyvendinimas“"
            >
              <CopyIcon />
              Kopijuoti testavimo užklausą
            </ActionButton>
          )}
          <InfoTip text="Duokite užklausą testuojančiam DI agentui. Jis patikrins produktą pagal sprendimus ir grąžins JSON, kurį čia importuosite. Nuorodą įrašykite skiltyje „Įgyvendinimas“." />
        </div>
      </div>
      {isAdding && (
        <ItemForm
          draftName={`new.${idea.id}`}
          onSave={(text) => void addVerificationItem(db, idea.id, text)}
          onClose={() => setIsAdding(false)}
        />
      )}
      {items.length === 0 && !isAdding && (
        <EmptyState icon={ListChecksIcon} title="Radinių dar nėra" />
      )}
      {(waitingCount > 0 || doneCount > 0) && (
        <div className="flex flex-wrap items-center justify-between gap-2">
          {waitingCount > 0 && (
            <CopyButton
              text={buildCombinedFixPrompt(items)}
              label={`Kopijuoti visus pataisymus (${waitingCount})`}
            />
          )}
          {doneCount > 0 && (
            <Label className="min-h-11 cursor-pointer">
              <Switch checked={isDoneHidden} onCheckedChange={setIsDoneHidden} />
              {isDoneHidden ? `Rodyti atliktas (${doneCount})` : "Slėpti atliktas"}
            </Label>
          )}
        </div>
      )}
      {visible.map((item) => (
        <VerificationItemCard key={item.id} item={item} attachments={attachments} />
      ))}
    </div>
  );
};
