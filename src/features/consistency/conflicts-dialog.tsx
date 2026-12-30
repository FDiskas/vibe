import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  FULL_ON_PHONE,
} from "@/components/ui/dialog";
import type { OpenedDialogProps } from "@/lib/use-opened-dialog";
import { cn } from "cn";
import { ConflictsSection, type ConflictsSectionProps } from "./conflicts-section";

export const ConflictsDialog = ({
  isOpen,
  onOpenChange,
  onCloseAutoFocus,
  ...section
}: ConflictsSectionProps & OpenedDialogProps) => (
  <Dialog open={isOpen} onOpenChange={onOpenChange}>
    <DialogContent
      className={cn(FULL_ON_PHONE, "sm:max-w-2xl")}
      onCloseAutoFocus={onCloseAutoFocus}
    >
      <DialogHeader>
        <DialogTitle>Prieštaravimai</DialogTitle>
        <DialogDescription>
          Lyginami tik priimti sprendimai. Pasirinkite teisingą teiginį. Kitas sprendimas pasikeis
          pagal jį, o pakeitimą galėsite grąžinti.
        </DialogDescription>
      </DialogHeader>
      <ConflictsSection {...section} />
    </DialogContent>
  </Dialog>
);
