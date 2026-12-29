import { FileInputIcon } from "lucide-react";
import { useMemo, useState } from "react";
import { toast } from "sonner";
import { DraftNote } from "@/components/draft-note";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { useEvolu } from "@/db/evolu";
import type { VerificationItem } from "@/db/rows";
import type { IdeaId } from "@/db/schema";
import { useDraft } from "@/lib/use-draft";
import { parseFindings, planFindingsImport } from "./findings";
import { importFindings } from "./verification-store";

interface ImportDialogProps {
  readonly ideaId: IdeaId;
  readonly items: ReadonlyArray<VerificationItem>;
}

export const ImportDialog = ({ ideaId, items }: ImportDialogProps) => {
  const db = useEvolu();
  const [isOpen, setIsOpen] = useState(false);
  const draft = useDraft(`findings.${ideaId}`);
  const parsed = useMemo(
    () => (draft.text.trim() ? parseFindings(draft.text) : null),
    [draft.text],
  );
  const findings = parsed && "findings" in parsed ? parsed.findings : null;
  const plan = findings && planFindingsImport(items, findings);

  const save = async (): Promise<void> => {
    if (!findings) return;
    const { added, updated } = await importFindings(db, ideaId, findings);
    toast.success(`Nauji punktai: ${added}, atnaujinti: ${updated}`);
    draft.clear();
    setIsOpen(false);
  };

  return (
    <Dialog open={isOpen} onOpenChange={setIsOpen}>
      <DialogTrigger asChild>
        <Button variant="outline">
          <FileInputIcon />
          Importuoti
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>Importuoti testuotojo radinius</DialogTitle>
          <DialogDescription>
            Įklijuokite JSON, kurį grąžino testuojantis agentas. Vienodi pavadinimai atnaujins
            esamus punktus.
          </DialogDescription>
        </DialogHeader>
        <Textarea
          aria-label="Radiniai JSON formatu"
          className="max-h-[45vh] min-h-48 font-mono"
          value={draft.text}
          aria-invalid={parsed !== null && !findings}
          onChange={(event) => draft.setText(event.target.value)}
        />
        <p role="status" className="min-h-5 text-sm text-muted-foreground">
          {plan && `Nauji: ${plan.added.length}, atnaujinami: ${plan.updated.length}`}
          {parsed && "problem" in parsed && parsed.problem}
        </p>
        <DialogFooter className="items-center">
          <DraftNote draft={draft} />
          <Button disabled={!findings || findings.length === 0} onClick={save}>
            <FileInputIcon />
            Importuoti
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};
