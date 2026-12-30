import { PlusIcon } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { useEvolu } from "@/db/evolu";
import type { Attachment, VerificationItem } from "@/db/rows";
import type { IdeaId } from "@/db/schema";
import { ItemForm } from "./item-form";
import { sortVerificationItems } from "./prompts";
import { VerificationItemCard } from "./verification-item";
import { addVerificationItem } from "./verification-store";

interface VerificationListProps {
  readonly ideaId: IdeaId;
  readonly items: ReadonlyArray<VerificationItem>;
  readonly attachments: ReadonlyArray<Attachment>;
}

/** The findings as a check list. The user can also write one by hand. */
export const VerificationList = ({ ideaId, items, attachments }: VerificationListProps) => {
  const db = useEvolu();
  const [isAdding, setIsAdding] = useState(false);
  const [isDoneHidden, setIsDoneHidden] = useState(false);
  const doneCount = items.filter(({ status }) => status === "done").length;
  const visible = sortVerificationItems(items).filter(
    ({ status }) => !(isDoneHidden && status === "done"),
  );
  return (
    <section aria-label="Patikros punktai" className="grid min-w-0 gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h4 className="text-base font-semibold">
          Patikros punktai{items.length > 0 && ` · padaryta ${doneCount} iš ${items.length}`}
        </h4>
        {doneCount > 0 && (
          <Label className="min-h-11 cursor-pointer">
            <Switch checked={isDoneHidden} onCheckedChange={setIsDoneHidden} />
            {isDoneHidden ? "Rodyti atliktus" : "Slėpti atliktus"}
          </Label>
        )}
      </div>
      {visible.map((item) => (
        <VerificationItemCard key={item.id} item={item} attachments={attachments} />
      ))}
      {isAdding ? (
        <ItemForm
          draftName={`new.${ideaId}`}
          onSave={(text) => void addVerificationItem(db, ideaId, text)}
          onClose={() => setIsAdding(false)}
        />
      ) : (
        <Button variant="ghost" className="justify-self-start" onClick={() => setIsAdding(true)}>
          <PlusIcon />
          Įrašyti punktą pačiam
        </Button>
      )}
    </section>
  );
};
