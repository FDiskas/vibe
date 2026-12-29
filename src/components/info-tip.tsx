import { InfoIcon } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";

/** Explains something on demand. It also opens on tap, because touch screens have no hover. */
export const InfoTip = ({ text }: { readonly text: string }) => {
  const [isOpen, setIsOpen] = useState(false);
  return (
    <Tooltip open={isOpen} onOpenChange={setIsOpen}>
      <TooltipTrigger asChild>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="text-muted-foreground"
          aria-label="Paaiškinimas"
          onClick={(event) => {
            event.preventDefault();
            setIsOpen(true);
          }}
        >
          <InfoIcon />
        </Button>
      </TooltipTrigger>
      <TooltipContent className="max-w-72 text-pretty">{text}</TooltipContent>
    </Tooltip>
  );
};
