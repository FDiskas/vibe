import { CheckIcon, FileUpIcon } from "lucide-react";
import { useMemo, useRef, useState, type ReactElement } from "react";
import { ActionButton } from "@/components/action-button";
import { DraftNote } from "@/components/draft-note";
import { InlineMarkdown } from "@/components/markdown/inline-markdown";
import { toPlainText } from "@/components/markdown/plain-text";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  FULL_ON_PHONE,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { cn } from "cn";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useEvolu } from "@/db/evolu";
import type { VerificationItem } from "@/db/rows";
import type { IdeaId } from "@/db/schema";
import { useDraft } from "@/lib/use-draft";
import { notifySuccess } from "@/lib/notify";
import { normalizeText } from "@/lib/text";
import { NOTHING_FOUND, parseFindings, type Finding } from "./findings";
import { importFindings } from "./verification-store";

interface FindingPreviewProps {
  readonly finding: Finding;
  readonly isKnown: boolean;
  readonly isChosen: boolean;
  readonly onChoose: (isChosen: boolean) => void;
}

const FindingPreview = ({ finding, isKnown, isChosen, onChoose }: FindingPreviewProps) => (
  <li>
    <Label className="flex min-h-11 cursor-pointer items-start gap-3 py-2 font-normal">
      <Checkbox
        className="mt-0.5"
        checked={isChosen}
        onCheckedChange={(checked) => onChoose(checked === true)}
      />
      <span className="grid min-w-0 flex-1 gap-1 [overflow-wrap:anywhere]">
        <span className="flex flex-wrap items-center gap-2 font-medium">
          <InlineMarkdown markdown={finding.title} />
          {isKnown && <Badge variant="outline">Atnaujinamas</Badge>}
          {finding.isDone && <Badge variant="secondary">Padaryta</Badge>}
        </span>
        {finding.detail && (
          <span className="line-clamp-3 text-muted-foreground">{toPlainText(finding.detail)}</span>
        )}
      </span>
    </Label>
  </li>
);

const FileButton = ({ onText }: { readonly onText: (text: string) => void }) => {
  const input = useRef<HTMLInputElement>(null);
  return (
    <>
      <input
        ref={input}
        type="file"
        accept=".json,.md,.txt,text/*,application/json"
        hidden
        aria-hidden
        tabIndex={-1}
        onChange={async ({ target }) => {
          const [file] = target.files ?? [];
          if (file) onText(await file.text());
          target.value = "";
        }}
      />
      <Button type="button" variant="outline" onClick={() => input.current?.click()}>
        <FileUpIcon />
        Pasirinkti failą
      </Button>
    </>
  );
};

interface ImportDialogProps {
  readonly ideaId: IdeaId;
  readonly items: ReadonlyArray<VerificationItem>;
  readonly trigger: ReactElement;
}

/** Takes the result of a tester as it came, and shows what the app understood before it saves. */
export const ImportDialog = ({ ideaId, items, trigger }: ImportDialogProps) => {
  const db = useEvolu();
  const [isOpen, setIsOpen] = useState(false);
  const [left, setLeft] = useState<ReadonlySet<string>>(new Set());
  const draft = useDraft(`findings.${ideaId}`);
  const parsed = useMemo(
    () => (draft.text.trim() ? parseFindings(draft.text) : null),
    [draft.text],
  );
  const findings = parsed && "findings" in parsed ? parsed.findings : null;
  const shown = findings?.length === 0 ? [NOTHING_FOUND] : (findings ?? []);
  const chosen = shown.filter(({ title }) => !left.has(title));
  const known = new Set(items.map(({ title }) => normalizeText(title)));

  const choose = (title: string, isChosen: boolean): void => {
    const next = new Set(left);
    if (isChosen) next.delete(title);
    else next.add(title);
    setLeft(next);
  };
  const save = async (): Promise<void> => {
    const { added, updated } = await importFindings(db, ideaId, chosen);
    notifySuccess(`Nauji punktai: ${added}, atnaujinti: ${updated}`);
    draft.clear();
    setIsOpen(false);
  };

  return (
    <Dialog open={isOpen} onOpenChange={setIsOpen}>
      <DialogTrigger asChild>{trigger}</DialogTrigger>
      <DialogContent className={cn(FULL_ON_PHONE, "sm:max-w-2xl")}>
        <DialogHeader>
          <DialogTitle>Patikros rezultatas</DialogTitle>
          <DialogDescription>
            Įklijuokite testuotojo atsakymą arba pasirinkite failą. Tinka paprastas sąrašas ir
            agento grąžintas tekstas.
          </DialogDescription>
        </DialogHeader>
        <div className="grid min-w-0 gap-3">
          <Textarea
            aria-label="Testuotojo atsakymas"
            placeholder={"- Mygtukas „Pirkti“ neveikia telefone\n- Nėra klaidos pranešimo"}
            className="max-h-[30vh] min-h-28"
            value={draft.text}
            aria-invalid={parsed !== null && !findings}
            onChange={(event) => draft.setText(event.target.value)}
          />
          <div className="flex flex-wrap items-center gap-2">
            <FileButton onText={draft.setText} />
            <DraftNote draft={draft} />
          </div>
          {parsed && "problem" in parsed && (
            <p role="status" className="text-sm text-destructive">
              {parsed.problem}
            </p>
          )}
          {shown.length > 0 && (
            <section aria-label="Rasti punktai" className="min-w-0 rounded-lg border px-3">
              <h3 className="pt-3 text-sm font-semibold">Ar viską supratome teisingai?</h3>
              <ul className="divide-y">
                {shown.map((finding, index) => (
                  <FindingPreview
                    key={`${index}${finding.title}`}
                    finding={finding}
                    isKnown={known.has(normalizeText(finding.title))}
                    isChosen={!left.has(finding.title)}
                    onChoose={(isChosen) => choose(finding.title, isChosen)}
                  />
                ))}
              </ul>
            </section>
          )}
        </div>
        <DialogFooter className="items-center">
          <ActionButton
            disabledReason={chosen.length > 0 ? null : "Įklijuokite patikros rezultatą"}
            onClick={save}
          >
            <CheckIcon />
            {chosen.length > 0 ? `Įrašyti punktus (${chosen.length})` : "Įrašyti punktus"}
          </ActionButton>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};
