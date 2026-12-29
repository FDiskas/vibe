import { notifySuccess } from "./notify";
import { createPromptStore } from "./prompt-store";

export const manualCopyPrompt = createPromptStore<string, void>();

/** Confirms only a copy that happened. A blocked clipboard opens a dialog for manual copying. */
export const copyText = async (text: string): Promise<boolean> => {
  try {
    await navigator.clipboard.writeText(text);
  } catch {
    await manualCopyPrompt.ask(text);
    return false;
  }
  notifySuccess("Nukopijuota");
  return true;
};
