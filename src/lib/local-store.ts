import { useSyncExternalStore } from "react";

const listeners = new Set<() => void>();

const notify = (): void => {
  for (const listener of listeners) listener();
};

const subscribe = (listener: () => void): (() => void) => {
  listeners.add(listener);
  window.addEventListener("storage", listener);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", listener);
  };
};

export const readLocal = (key: string): string | null => localStorage.getItem(key);

export const writeLocal = (key: string, value: string | null): void => {
  if (value === null) localStorage.removeItem(key);
  else localStorage.setItem(key, value);
  notify();
};

export const useLocalValue = (key: string): string | null =>
  useSyncExternalStore(subscribe, () => readLocal(key));
