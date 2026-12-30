import { CheckIcon, ExternalLinkIcon } from "lucide-react";
import { useState } from "react";
import { Disclosure } from "@/components/disclosure";
import { DraftNote } from "@/components/draft-note";
import { TitledEditor } from "@/components/markdown/titled-editor";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useEvolu } from "@/db/evolu";
import type { Idea } from "@/db/rows";
import { saveIdeaState, setImplementationMark, updateIdea } from "@/features/board/idea-store";
import { notifySuccess, notifyWithUndo } from "@/lib/notify";
import { useDraft } from "@/lib/use-draft";

const toWebUrl = (text: string): string | null => {
  const candidate = /^https?:\/\//i.test(text) ? text : `https://${text}`;
  return URL.canParse(candidate) ? new URL(candidate).href : null;
};

interface ImplementationFormProps {
  readonly idea: Idea;
  /** Lets a button outside of the form save it. */
  readonly formId: string;
}

/** The address of the product. The first one also marks the idea as being implemented. */
export const ImplementationForm = ({ idea, formId }: ImplementationFormProps) => {
  const db = useEvolu();
  const { id, implementationUrl, implementationNotes, status, isImplementing } = idea;
  const url = useDraft(`implementation-url.${id}`, implementationUrl ?? "");
  const notes = useDraft(`implementation-notes.${id}`, implementationNotes ?? "");
  const [problem, setProblem] = useState<string | null>(null);
  const isChanged = url.isSaved || notes.isSaved;
  const clear = (): void => {
    url.clear();
    notes.clear();
    setProblem(null);
  };

  const save = (): void => {
    const typed = url.text.trim();
    const validUrl = typed ? toWebUrl(typed) : null;
    const isUnfinished = typed ? validUrl === null : implementationUrl === null && !notes.isSaved;
    if (isUnfinished) {
      setProblem("Įrašykite visą puslapio adresą, pavyzdžiui, https://pavyzdys.lt");
      return;
    }
    updateIdea(db, id, {
      implementationUrl: validUrl,
      implementationNotes: notes.text || null,
    });
    clear();
    if (validUrl && !implementationUrl && status === "ready" && !isImplementing) {
      setImplementationMark(db, idea, true);
      notifyWithUndo("Nuoroda įrašyta, idėja pažymėta „Įgyvendinama“", () =>
        saveIdeaState(db, id, idea),
      );
    } else notifySuccess("Išsaugota");
  };

  return (
    <form
      id={formId}
      noValidate
      className="grid min-w-0 gap-3"
      onSubmit={(event) => {
        event.preventDefault();
        save();
      }}
    >
      <div className="grid gap-2">
        <Label htmlFor="implementation-url">Produkto adresas</Label>
        <div className="flex gap-2">
          <Input
            id="implementation-url"
            inputMode="url"
            autoComplete="off"
            placeholder="https://"
            value={url.text}
            aria-invalid={problem !== null}
            aria-describedby={problem ? "implementation-url-problem" : undefined}
            onChange={(event) => {
              url.setText(event.target.value);
              setProblem(null);
            }}
          />
          {implementationUrl && !url.isSaved && (
            <Button variant="outline" asChild>
              <a href={implementationUrl} target="_blank" rel="noopener noreferrer">
                <ExternalLinkIcon />
                Atverti
              </a>
            </Button>
          )}
        </div>
        {problem && (
          <p id="implementation-url-problem" className="text-sm text-destructive">
            {problem}
          </p>
        )}
      </div>
      <Disclosure title="Pastabos" open={notes.isSaved || Boolean(implementationNotes)}>
        <TitledEditor
          label="Pastabos apie įgyvendinimą"
          value={notes.text}
          onChange={notes.setText}
        />
      </Disclosure>
      {isChanged && (implementationUrl !== null || notes.isSaved) && (
        <div className="flex flex-wrap items-center justify-end gap-2">
          <DraftNote draft={{ ...url, isSaved: isChanged, clear }} />
          <Button type="submit" variant="outline">
            <CheckIcon />
            Įrašyti pakeitimus
          </Button>
        </div>
      )}
    </form>
  );
};
