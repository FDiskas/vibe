import { useCallback, useRef, useState } from "react";

/** What a dialog needs when a control elsewhere opens it. */
export interface OpenedDialogProps {
  readonly isOpen: boolean;
  readonly onOpenChange: (isOpen: boolean) => void;
  /** Gives the focus back to the control that opened the dialog. */
  readonly onCloseAutoFocus: (event: Event) => void;
}

interface OpenedDialog {
  readonly props: OpenedDialogProps;
  /** Opens the dialog and remembers where the focus returns. */
  readonly open: (opener: HTMLElement | null) => void;
}

export const useOpenedDialog = (): OpenedDialog => {
  const [isOpen, setIsOpen] = useState(false);
  const opener = useRef<HTMLElement | null>(null);
  const open = useCallback((element: HTMLElement | null): void => {
    opener.current = element;
    setIsOpen(true);
  }, []);
  const onCloseAutoFocus = useCallback((event: Event): void => {
    if (!opener.current?.isConnected) return;
    event.preventDefault();
    opener.current.focus();
  }, []);
  return { props: { isOpen, onOpenChange: setIsOpen, onCloseAutoFocus }, open };
};
