import { createPromptStore } from "./prompt-store";

export interface ConfirmQuestion {
  readonly title: string;
  readonly description: string;
  readonly actionLabel: string;
  readonly isDestructive?: boolean;
  /** Text that the user must type before the action unlocks. */
  readonly requiredText?: string;
}

export const confirmPrompt = createPromptStore<ConfirmQuestion, boolean>();
export const confirm = confirmPrompt.ask;
