import { CheckIcon, ExternalLinkIcon } from "lucide-react";
import { DraftNote } from "@/components/draft-note";
import { MarkdownEditor } from "@/components/markdown/markdown-editor";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useEvolu } from "@/db/evolu";
import type { Idea } from "@/db/rows";
import { updateIdea } from "@/features/board/idea-store";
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
          {idea.implementationUrl && (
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
      <MarkdownEditor
        label="Pastabos"
        placeholder="Pastabos"
        value={notes.text}
        onChange={notes.setText}
      />
      <div className="flex flex-wrap items-center justify-end gap-2">
        <DraftNote draft={{ ...url, isSaved: url.isSaved || notes.isSaved, clear }} />
        <Button type="submit" disabled={isInvalid || (!url.isSaved && !notes.isSaved)}>
          <CheckIcon />
          Įrašyti
        </Button>
      </div>
    </form>
  );
};
