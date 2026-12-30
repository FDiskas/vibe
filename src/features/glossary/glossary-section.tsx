import { BookOpenIcon, CheckIcon, PencilIcon, PlusIcon, Trash2Icon, XIcon } from "lucide-react";
import { useState } from "react";
import { ActionButton } from "@/components/action-button";
import { EmptyState } from "@/components/empty-state";
import { IconButton } from "@/components/icon-button";
import { InlineMarkdown } from "@/components/markdown/inline-markdown";
import { MarkdownView } from "@/components/markdown/markdown-view";
import { toPlainText } from "@/components/markdown/plain-text";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useEvolu } from "@/db/evolu";
import type { GlossaryTerm } from "@/db/rows";
import type { IdeaId } from "@/db/schema";
import { notifyWithUndo } from "@/lib/notify";
import { useDraft } from "@/lib/use-draft";
import { saveManualTerm, setTermDeleted } from "./glossary-store";

interface TermFormProps {
  readonly ideaId: IdeaId;
  readonly term: GlossaryTerm | null;
  readonly onClose: () => void;
}

const TermForm = ({ ideaId, term, onClose }: TermFormProps) => {
  const db = useEvolu();
  const formId = term?.id ?? `new.${ideaId}`;
  const name = useDraft(`term-name.${formId}`, term?.term);
  const definition = useDraft(`term-definition.${formId}`, term?.definitionMarkdown);
  const close = (): void => {
    name.clear();
    definition.clear();
    onClose();
  };
  return (
    <form
      className="grid gap-3 rounded-md border p-3"
      onSubmit={(event) => {
        event.preventDefault();
        saveManualTerm(db, ideaId, {
          id: term?.id ?? null,
          term: name.text,
          definition: definition.text,
        });
        close();
      }}
    >
      <div className="grid gap-2">
        <Label htmlFor={`term-${formId}`}>Terminas</Label>
        <Input
          id={`term-${formId}`}
          autoFocus
          value={name.text}
          onChange={(event) => name.setText(event.target.value)}
        />
      </div>
      <div className="grid gap-2">
        <Label htmlFor={`definition-${formId}`}>Reikšmė</Label>
        <Textarea
          id={`definition-${formId}`}
          value={definition.text}
          onChange={(event) => definition.setText(event.target.value)}
        />
      </div>
      <div className="flex flex-wrap items-center justify-end gap-2">
        <Button type="button" variant="ghost" onClick={close}>
          <XIcon />
          Atšaukti
        </Button>
        <ActionButton
          type="submit"
          disabledReason={
            name.text.trim() && definition.text.trim() ? null : "Įrašykite terminą ir reikšmę"
          }
        >
          <CheckIcon />
          Įrašyti
        </ActionButton>
      </div>
    </form>
  );
};

interface GlossarySectionProps {
  readonly ideaId: IdeaId;
  readonly glossary: ReadonlyArray<GlossaryTerm>;
}

export const GlossarySection = ({ ideaId, glossary }: GlossarySectionProps) => {
  const db = useEvolu();
  const [editedId, setEditedId] = useState<GlossaryTerm["id"] | "new" | null>(null);
  const closeForm = () => setEditedId(null);
  return (
    <div className="grid gap-3">
      {glossary.length === 0 && editedId === null && (
        <EmptyState icon={BookOpenIcon} title="Terminai atsiras iš sprendimų arba pridėkite savo" />
      )}
      <ul className="divide-y">
        {glossary.map((term) => (
          <li key={term.id} className="py-2">
            {editedId === term.id ? (
              <TermForm ideaId={ideaId} term={term} onClose={closeForm} />
            ) : (
              <div className="flex items-start gap-1">
                <div className="min-w-0 flex-1 py-1.5">
                  <p className="text-sm font-medium break-words">
                    <InlineMarkdown markdown={term.term} />
                  </p>
                  <MarkdownView
                    markdown={term.definitionMarkdown}
                    className="text-muted-foreground"
                  />
                </div>
                <IconButton
                  label={`Redaguoti „${toPlainText(term.term)}“`}
                  icon={<PencilIcon />}
                  onClick={() => setEditedId(term.id)}
                />
                <IconButton
                  label={`Pašalinti „${toPlainText(term.term)}“`}
                  icon={<Trash2Icon />}
                  onClick={() => {
                    setTermDeleted(db, term.id, true);
                    notifyWithUndo("Terminas pašalintas", () => setTermDeleted(db, term.id, false));
                  }}
                />
              </div>
            )}
          </li>
        ))}
      </ul>
      {editedId === "new" ? (
        <TermForm ideaId={ideaId} term={null} onClose={closeForm} />
      ) : (
        <Button variant="outline" className="justify-self-start" onClick={() => setEditedId("new")}>
          <PlusIcon />
          Pridėti terminą
        </Button>
      )}
    </div>
  );
};
