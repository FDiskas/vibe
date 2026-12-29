import { useCallback } from "react";
import { LOCAL_KEYS } from "./local-keys";
import { useLocalValue, writeLocal } from "./local-store";

export interface Draft {
  readonly text: string;
  readonly isSaved: boolean;
  readonly setText: (text: string) => void;
  readonly clear: () => void;
}

/** Keeps unsent text on this device until the user sends or clears it. */
export const useDraft = (name: string, initialText = ""): Draft => {
  const key = `${LOCAL_KEYS.draftPrefix}${name}`;
  const stored = useLocalValue(key);
  const setText = useCallback(
    (text: string) => writeLocal(key, text === initialText ? null : text),
    [key, initialText],
  );
  const clear = useCallback(() => writeLocal(key, null), [key]);
  return {
    text: stored ?? initialText,
    isSaved: stored !== null,
    setText,
    clear,
  };
};
