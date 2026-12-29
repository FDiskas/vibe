import { useSyncExternalStore } from "react";

/** One value that lives outside React, for work that goes on while its screen is closed. */
export const createValueStore = <Value>(initial: Value) => {
  let value = initial;
  const listeners = new Set<() => void>();
  const subscribe = (listener: () => void): (() => void) => {
    listeners.add(listener);
    return () => listeners.delete(listener);
  };
  return {
    read: (): Value => value,
    subscribe,
    write: (next: Value): void => {
      value = next;
      for (const listener of listeners) listener();
    },
    /** Renders again only when the selected part changes, so select a stable part. */
    useSelected: <Part>(select: (value: Value) => Part): Part =>
      useSyncExternalStore(subscribe, () => select(value)),
  };
};
