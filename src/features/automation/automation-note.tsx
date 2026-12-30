import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { useSettings } from "@/features/settings/setting-store";
import { AutomationQuestion, useIsAutomationAsked } from "./automation-question";
import { automationPlanOf } from "./level";

/** The same question as one quiet line, for the board. The cap is visible before the answer. */
export const AutomationNote = () => {
  const isAsked = useIsAutomationAsked();
  const { cap } = automationPlanOf(useSettings());
  const [isOpen, setIsOpen] = useState(false);
  if (isAsked) return null;
  return (
    <p
      data-automation-note
      className="flex flex-wrap items-center gap-x-3 px-4 text-sm text-muted-foreground"
    >
      {cap > 0
        ? `Amber dirba pati ir išleis iki ${cap} € per mėnesį.`
        : "Amber pati daro tik nemokamus darbus."}
      <Button variant="link" className="px-0" onClick={() => setIsOpen(true)}>
        Pasirinkti biudžetą
      </Button>
      <Dialog open={isOpen} onOpenChange={setIsOpen}>
        <DialogContent className="max-h-[90dvh] overflow-y-auto">
          <DialogTitle>DI biudžetas</DialogTitle>
          <DialogDescription className="sr-only">
            Mėnesio suma ir tai, kiek Amber daro pati
          </DialogDescription>
          <AutomationQuestion />
        </DialogContent>
      </Dialog>
    </p>
  );
};
