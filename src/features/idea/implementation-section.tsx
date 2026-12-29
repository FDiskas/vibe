import { CheckIcon, ExternalLinkIcon } from "lucide-react";
import { ActionButton } from "@/components/action-button";
import { DraftNote } from "@/components/draft-note";
import { TitledEditor } from "@/components/markdown/titled-editor";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useEvolu } from "@/db/evolu";
import type { Idea } from "@/db/rows";
import { updateIdea } from "@/features/board/idea-store";
import { notifySuccess } from "@/lib/notify";
import { useDraft } from "@/lib/use-draft";

const toWebUrl = (text: string): string | null => {
  const candidate = /^https?:\/\//i.test(text) ? text : `https://${text}`;
  return URL.canParse(candidate) ? new URL(candidate).href : null;
};

export const ImplementationSection = ({ idea }: { readonly idea: Idea }) => {
  const db = useEvolu();
  const url = useDraft(`implementation-url.${idea.id}`, idea.implementationUrl ?? "");
  const notes = useDraft(`implementation-notes.${idea.id}`, idea.implementationNotes ?? "");
  const typedUrl = url.text.trim();
  const validUrl = typedUrl ? toWebUrl(typedUrl) : null;
  const isInvalid = typedUrl !== "" && validUrl === null;
  const isChanged = url.isSaved || notes.isSaved;
  const unchanged = isChanged ? null : "Pakeitimų nėra";
  const clear = (): void => {
    url.clear();
    notes.clear();
  };

  return (
    <form
      className="grid min-w-0 gap-4"
      onSubmit={(event) => {
        event.preventDefault();
        updateIdea(db, idea.id, {
          implementationUrl: validUrl,
          implementationNotes: notes.text || null,
        });
        clear();
        notifySuccess("Išsaugota");
      }}
    >
      <div className="grid gap-2">
        <Label htmlFor="implementation-url">Nuoroda</Label>
        <div className="flex gap-2">
          <Input
            id="implementation-url"
            inputMode="url"
            autoComplete="off"
            placeholder="https://"
            value={url.text}
            aria-invalid={isInvalid}
            onChange={(event) => url.setText(event.target.value)}
          />
          {idea.implementationUrl && !url.isSaved && (
            <Button variant="outline" asChild>
              <a href={idea.implementationUrl} target="_blank" rel="noopener noreferrer">
                <ExternalLinkIcon />
                Atverti
              </a>
            </Button>
          )}
        </div>
        {isInvalid && <p className="text-sm text-destructive">Įrašykite visą puslapio adresą.</p>}
      </div>
      <TitledEditor label="Pastabos" value={notes.text} onChange={notes.setText} />
      <div className="flex flex-wrap items-center justify-end gap-2">
        <DraftNote draft={{ ...url, isSaved: isChanged, clear }} />
        <ActionButton
          type="submit"
          variant="outline"
          disabledReason={isInvalid ? "Pataisykite nuorodą" : unchanged}
        >
          <CheckIcon />
          Įrašyti
        </ActionButton>
      </div>
    </form>
  );
};
