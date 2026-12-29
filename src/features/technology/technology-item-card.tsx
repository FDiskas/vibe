import { CheckIcon, CircleHelpIcon, PencilIcon, RotateCcwIcon, XIcon } from "lucide-react";
import { useState } from "react";
import { MarkdownView } from "@/components/markdown/markdown-view";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useEvolu } from "@/db/evolu";
import type { Question } from "@/db/rows";
import { confirm } from "@/lib/confirm";
import { notifyWithUndo } from "@/lib/notify";
import { IDEA_STATUS_LABELS, TECHNOLOGY_AREA_LABELS } from "@/shared/statuses";
import { ItemEditor } from "./item-editor";
import type { ItemState, ItemView } from "./item-state";
import { acceptItems, rejectItems, restoreItems, turnItemIntoQuestion } from "./technology-store";

const STATE_LABELS: Record<ItemState, string> = {
  pending: "Laukia jūsų sprendimo",
  accepted: "Priimta",
  discussed: "Aptariama klausimuose",
  cancelled: "Klausimas atšauktas",
  rejected: "Atmesta",
};

interface TechnologyItemCardProps {
  readonly view: ItemView;
  readonly questions: ReadonlyArray<Question>;
}

const PendingActions = ({
  view: { item },
  questions,
  onEdit,
}: TechnologyItemCardProps & { readonly onEdit: () => void }) => {
  const db = useEvolu();
  const reject = (): void => {
    rejectItems(db, [item]);
    notifyWithUndo("Technologija atmesta", () => restoreItems(db, [item]));
  };
  return (
    <>
      <Button onClick={() => acceptItems(db, [item], questions)}>
        <CheckIcon />
        Priimti
      </Button>
      <Button variant="outline" onClick={onEdit}>
        <PencilIcon />
        Redaguoti
      </Button>
      <Button variant="ghost" onClick={reject}>
        <XIcon />
        Atmesti
      </Button>
    </>
  );
};

const RejectedActions = ({ view: { item } }: Pick<TechnologyItemCardProps, "view">) => {
  const db = useEvolu();
  const ask = async (): Promise<void> => {
    const isConfirmed = await confirm({
      title: "Paversti klausimu?",
      description: `Bus sukurtas klausimas apie „${item.choice}“. Jei idėja analizuojama, ji grįš į „${IDEA_STATUS_LABELS.questions}“.`,
      actionLabel: "Sukurti klausimą",
    });
    if (isConfirmed) await turnItemIntoQuestion(db, item);
  };
  return (
    <>
      <Button variant="outline" onClick={ask}>
        <CircleHelpIcon />
        Paversti klausimu
      </Button>
      <Button variant="ghost" onClick={() => restoreItems(db, [item])}>
        <RotateCcwIcon />
        Grąžinti
      </Button>
    </>
  );
};

const ItemDetails = ({ view: { item, choice, reason } }: Pick<TechnologyItemCardProps, "view">) => (
  <div className="grid min-w-0 gap-2 text-sm [overflow-wrap:anywhere]">
    <div className="text-base font-medium">
      <MarkdownView markdown={choice} />
    </div>
    <p>{reason}</p>
    <div>
      <p className="text-xs font-medium text-muted-foreground">Alternatyvos</p>
      <MarkdownView markdown={item.alternativesMarkdown} />
    </div>
    {item.sourcesMarkdown ? (
      <div>
        <p className="text-xs font-medium text-muted-foreground">Šaltiniai</p>
        <MarkdownView markdown={item.sourcesMarkdown} />
      </div>
    ) : (
      <p className="text-xs text-muted-foreground">
        Be šaltinių: versijas, ribas ir kainas patikrinkite patys
      </p>
    )}
  </div>
);

/** One technology choice. Nothing changes in the idea until the user accepts it. */
export const TechnologyItemCard = ({ view, questions }: TechnologyItemCardProps) => {
  const [isEditing, setIsEditing] = useState(false);
  const { item, state } = view;
  const isEdited = isEditing && state === "pending";
  return (
    <li
      data-technology-state={state}
      data-technology-area={item.area}
      className="grid min-w-0 gap-3 p-4"
    >
      <div className="flex flex-wrap items-center gap-2">
        <h5 className="min-w-0 text-sm font-medium text-muted-foreground">
          {TECHNOLOGY_AREA_LABELS[item.area]}
        </h5>
        <Badge variant={state === "accepted" ? "default" : "outline"}>{STATE_LABELS[state]}</Badge>
        {state === "accepted" && <Badge variant="secondary">ADR</Badge>}
      </div>
      {isEdited ? (
        <ItemEditor item={item} onClose={() => setIsEditing(false)} />
      ) : (
        <ItemDetails view={view} />
      )}
      {!isEdited && (state === "pending" || state === "rejected") && (
        <div className="flex flex-wrap gap-2">
          {state === "pending" ? (
            <PendingActions view={view} questions={questions} onEdit={() => setIsEditing(true)} />
          ) : (
            <RejectedActions view={view} />
          )}
        </div>
      )}
    </li>
  );
};
