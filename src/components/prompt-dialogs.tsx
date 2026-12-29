import { useState } from "react";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { manualCopyPrompt } from "@/lib/clipboard";
import { confirmPrompt, type ConfirmQuestion } from "@/lib/confirm";
import type { PendingPrompt } from "@/lib/prompt-store";

const ConfirmDialog = ({ question, answer }: PendingPrompt<ConfirmQuestion, boolean>) => {
  const [typedText, setTypedText] = useState("");
  const { title, description, actionLabel, isDestructive = false, requiredText } = question;
  const isLocked = requiredText !== undefined && typedText.trim() !== requiredText;
  return (
    <AlertDialog open onOpenChange={(isOpen) => !isOpen && answer(false)}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{title}</AlertDialogTitle>
          <AlertDialogDescription>{description}</AlertDialogDescription>
        </AlertDialogHeader>
        {requiredText !== undefined && (
          <div className="grid gap-2">
            <Label htmlFor="confirm-text">Kad patvirtintumėte, įrašykite „{requiredText}“</Label>
            <Input
              id="confirm-text"
              value={typedText}
              autoComplete="off"
              onChange={(event) => setTypedText(event.target.value)}
            />
          </div>
        )}
        <AlertDialogFooter>
          <AlertDialogCancel>Atšaukti</AlertDialogCancel>
          <AlertDialogAction
            variant={isDestructive ? "destructive" : "default"}
            disabled={isLocked}
            onClick={() => answer(true)}
          >
            {actionLabel}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
};

const ManualCopyDialog = ({ question, answer }: PendingPrompt<string, void>) => (
  <Dialog open onOpenChange={(isOpen) => !isOpen && answer()}>
    <DialogContent>
      <DialogHeader>
        <DialogTitle>Nukopijuokite patys</DialogTitle>
        <DialogDescription>
          Naršyklė neleido kopijuoti. Tekstas pažymėtas – paspauskite Ctrl+C arba ⌘C.
        </DialogDescription>
      </DialogHeader>
      <Textarea
        readOnly
        value={question}
        aria-label="Kopijuojamas tekstas"
        className="max-h-80 font-mono"
        onFocus={(event) => event.target.select()}
      />
    </DialogContent>
  </Dialog>
);

/** Every question that code can ask from anywhere in the app. */
export const PromptDialogs = () => {
  const confirmation = confirmPrompt.usePending();
  const manualCopy = manualCopyPrompt.usePending();
  return (
    <>
      {confirmation && <ConfirmDialog {...confirmation} />}
      {manualCopy && <ManualCopyDialog {...manualCopy} />}
    </>
  );
};
