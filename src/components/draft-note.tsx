import { EraserIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { confirm } from "@/lib/confirm";
import type { Draft } from "@/lib/use-draft";

const clearAfterQuestion = async (clear: () => void): Promise<void> => {
  const isConfirmed = await confirm({
    title: "Išvalyti juodraštį?",
    description: "Neįrašytas tekstas dings ir jo nebeatgausite.",
    actionLabel: "Išvalyti juodraštį",
    isDestructive: true,
  });
  if (isConfirmed) clear();
};

/** Tells that unsent text is safe and lets the user clear it. */
export const DraftNote = ({ draft: { isSaved, clear } }: { readonly draft: Draft }) =>
  isSaved && (
    <div className="flex items-center gap-1 text-xs text-muted-foreground">
      <span>Juodraštis išsaugotas</span>
      <Button type="button" variant="ghost" onClick={() => void clearAfterQuestion(clear)}>
        <EraserIcon />
        Išvalyti
      </Button>
    </div>
  );
