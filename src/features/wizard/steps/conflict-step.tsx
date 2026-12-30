import { ArrowRightIcon } from "lucide-react";
import { useId, useState } from "react";
import { ActionButton } from "@/components/action-button";
import { ChoiceCards, type Choice } from "@/components/choice-cards";
import { useEvolu } from "@/db/evolu";
import type { Conflict } from "@/db/rows";
import { adviseOnConflict } from "@/features/consistency/conflict-advice";
import { dismissConflict } from "@/features/consistency/conflict-store";
import { chooseWinner, resolveInOwnWords } from "@/features/consistency/resolve-conflict";
import { nameSource } from "@/features/consistency/source-name";
import { withUndo } from "@/features/questions/save-answer";
import { notifyWithUndo } from "@/lib/notify";
import { plural } from "@/lib/plural";
import { useDraft } from "@/lib/use-draft";
import { CONFLICT_SIDES } from "@/shared/statuses";
import { OWN_WORDS, OwnWords, ownWordsChoice } from "../own-words";
import { StepFrame } from "../step-frame";
import { useWizard } from "../use-wizard";

const BOTH_TRUE = "both";
const LEFT = { one: "prieštaravimas", few: "prieštaravimai", other: "prieštaravimų" };

/** Two decisions that cannot both hold. One press on a statement settles it. */
export const ConflictStep = ({ conflict }: { readonly conflict: Conflict }) => {
  const db = useEvolu();
  const formId = useId();
  const { rows, facts } = useWizard();
  const { questions } = rows;
  const advice = adviseOnConflict(conflict, questions);
  const [selected, setSelected] = useState<string>(advice.side);
  const ownWords = useDraft(`conflict.${conflict.id}`);
  const text = ownWords.text.trim();
  const choices: Choice[] = [
    ...CONFLICT_SIDES.map((side) => ({
      id: side,
      label: conflict[`statement${side}`],
      detail: nameSource(conflict[`source${side}`], rows),
      recommendation: side === advice.side ? advice.why : null,
    })),
    { id: BOTH_TRUE, label: "Tinka abu", detail: "Tai ne prieštaravimas, nieko nekeisti" },
    ownWordsChoice,
  ];

  const change = async (choice: string): Promise<void> => {
    if (choice === BOTH_TRUE) dismissConflict(db, conflict.id);
    else if (choice === OWN_WORDS) await resolveInOwnWords(db, conflict, text);
    else await chooseWinner(db, { conflict, questions, winner: choice === "A" ? "A" : "B" });
  };
  const settle = async (choice: string): Promise<void> => {
    if (choice === OWN_WORDS && text === "") return;
    const undo = await withUndo(db, conflict.ideaId, () => change(choice));
    ownWords.clear();
    notifyWithUndo("Prieštaravimas išspręstas", () => void undo());
  };

  return (
    <StepFrame
      title={advice.topic || "Du sprendimai nesuderinami"}
      kicker={`Šie sprendimai negali galioti kartu. Liko ${plural(facts.conflicts.length, LEFT)}`}
      primary={
        <ActionButton
          type="submit"
          form={formId}
          disabledReason={selected === OWN_WORDS && text === "" ? "Įrašykite teiginį" : null}
        >
          Toliau
          <ArrowRightIcon />
        </ActionButton>
      }
    >
      <p className="text-sm text-muted-foreground">
        Paspauskite teisingą teiginį. Kitas sprendimas pasikeis pagal jį.
      </p>
      <form
        id={formId}
        className="grid min-w-0 gap-4"
        onSubmit={(event) => {
          event.preventDefault();
          void settle(selected);
        }}
      >
        <ChoiceCards
          isOnly
          isSideBySide
          legend={advice.topic}
          choices={choices}
          value={selected}
          onChange={setSelected}
          onPick={(id) => {
            if (id !== OWN_WORDS) void settle(id);
          }}
        />
        {selected === OWN_WORDS && <OwnWords draft={ownWords} label="Kaip turi būti iš tikrųjų" />}
      </form>
    </StepFrame>
  );
};
