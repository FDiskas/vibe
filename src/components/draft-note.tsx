import { EraserIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { Draft } from "@/lib/use-draft";

/** Tells that unsent text is safe and lets the user clear it. */
export const DraftNote = ({ draft: { isSaved, clear } }: { readonly draft: Draft }) =>
  isSaved && (
    <div className="flex items-center gap-1 text-xs text-muted-foreground">
      <span>Juodraštis išsaugotas</span>
      <Button type="button" variant="ghost" onClick={clear}>
        <EraserIcon />
        Išvalyti
      </Button>
    </div>
  );
