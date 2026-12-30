import { useId } from "react";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import type { Draft } from "@/lib/use-draft";

/** The id of the choice that opens the text field. */
export const OWN_WORDS = "own-words";

export const ownWordsChoice = {
  id: OWN_WORDS,
  label: "Kitaip",
  detail: "Parašysiu savais žodžiais",
};

interface OwnWordsProps {
  readonly draft: Draft;
  readonly label: string;
}

/** The one text field of a step. It stands there only after the user asks for it. */
export const OwnWords = ({ draft, label }: OwnWordsProps) => {
  const id = useId();
  return (
    <div className="grid gap-2">
      <Label htmlFor={id}>{label}</Label>
      <Textarea
        id={id}
        autoFocus
        className="max-h-[40dvh] min-h-24"
        value={draft.text}
        onChange={(event) => draft.setText(event.target.value)}
        onKeyDown={(event) => {
          if (event.key !== "Enter" || !(event.ctrlKey || event.metaKey)) return;
          event.preventDefault();
          event.currentTarget.form?.requestSubmit();
        }}
      />
    </div>
  );
};
