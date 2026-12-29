import { useSyncExternalStore } from "react";

const SECOND_MS = 1000;

const subscribeToSeconds = (listener: () => void): (() => void) => {
  const timer = setInterval(listener, SECOND_MS);
  return () => clearInterval(timer);
};
const subscribeToNothing = () => () => undefined;

const currentSecond = (): number => Math.floor(Date.now() / SECOND_MS) * SECOND_MS;

/** The current time in whole seconds, updated while something on screen depends on it. */
export const useNow = (isTicking: boolean): number =>
  useSyncExternalStore(isTicking ? subscribeToSeconds : subscribeToNothing, currentSecond);
