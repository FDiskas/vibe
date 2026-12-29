import { toast } from "sonner";

const UNDO_VISIBLE_MS = 8000;

export const toastWithUndo = (message: string, undo: () => void): void => {
  toast(message, {
    duration: UNDO_VISIBLE_MS,
    action: { label: "Atšaukti", onClick: undo },
  });
};
