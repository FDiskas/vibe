import { toast } from "sonner";

type NoticeType = "success" | "info" | "error" | "undo" | "update";

interface NoticeOptions {
  readonly description?: string;
  readonly action?: { readonly label: string; readonly onClick: () => void };
}

const VISIBLE_MS: Record<NoticeType, number> = {
  success: 4000,
  info: 6000,
  error: 8000,
  undo: 8000,
  update: Number.POSITIVE_INFINITY,
};

const shown = new Map<NoticeType, string | number>();

/** A new notice replaces the older one of the same type, so notices never pile up. */
const show = (type: NoticeType, message: string, options: NoticeOptions = {}): string | number => {
  const previous = shown.get(type);
  if (previous !== undefined) toast.dismiss(previous);
  const create = type === "success" || type === "error" ? toast[type] : toast;
  const notice = create(message, { duration: VISIBLE_MS[type], ...options });
  shown.set(type, notice);
  return notice;
};

export const notifySuccess = (message: string, options?: NoticeOptions): void => {
  show("success", message, options);
};

export const notifyInfo = (message: string, options?: NoticeOptions): void => {
  show("info", message, options);
};

export const notifyError = (message: string, options?: NoticeOptions): void => {
  show("error", message, options);
};

/** Returns a function that takes the notice away, for when the undo makes no sense any more. */
export const notifyWithUndo = (
  message: string,
  undo: () => void,
  options?: Pick<NoticeOptions, "description">,
): (() => void) => {
  const notice = show("undo", message, {
    ...options,
    action: { label: "Atšaukti", onClick: undo },
  });
  return () => {
    toast.dismiss(notice);
  };
};

/** Stays until the user reloads the page or the page reloads itself. */
export const notifyUpdate = (message: string, options: NoticeOptions): void => {
  show("update", message, options);
};
