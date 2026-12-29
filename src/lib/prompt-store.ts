import { useSyncExternalStore } from "react";

export interface PendingPrompt<Question, Answer> {
  readonly question: Question;
  readonly answer: (value: Answer) => void;
}

export interface PromptStore<Question, Answer> {
  /** Shows the prompt and resolves with what the user picked. */
  readonly ask: (question: Question) => Promise<Answer>;
  readonly usePending: () => PendingPrompt<Question, Answer> | null;
}

/** Connects code that needs an answer to one dialog mounted at the top of the app. */
export const createPromptStore = <Question, Answer>(): PromptStore<Question, Answer> => {
  let queue: ReadonlyArray<PendingPrompt<Question, Answer>> = [];
  const listeners = new Set<() => void>();
  const setQueue = (next: typeof queue): void => {
    queue = next;
    for (const listener of listeners) listener();
  };
  const subscribe = (listener: () => void): (() => void) => {
    listeners.add(listener);
    return () => listeners.delete(listener);
  };

  return {
    ask: (question) =>
      new Promise((resolve) => {
        const prompt: PendingPrompt<Question, Answer> = {
          question,
          answer: (value) => {
            setQueue(queue.filter((item) => item !== prompt));
            resolve(value);
          },
        };
        setQueue([...queue, prompt]);
      }),
    usePending: () => useSyncExternalStore(subscribe, () => queue[0] ?? null),
  };
};
