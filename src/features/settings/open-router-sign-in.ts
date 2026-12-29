import {
  clearOpenRouterPkcePending,
  completeOpenRouterPkceFromUrl,
  loadOpenRouterPkcePending,
  startOpenRouterPkceLogin,
} from "@tanstack/ai-openrouter/pkce";
import { useEffect, useEffectEvent } from "react";
import { settingsPath } from "@/app/router";
import { closeSignInWindow, openSignInWindow } from "./sign-in-window";

const CHANNEL = "vibe:open-router-sign-in";

const hasCode = (): boolean => new URLSearchParams(location.search).has("code");

/** Opens the OpenRouter sign-in page. Call it directly from a click, or the browser blocks the window. */
export const beginOpenRouterSignIn = (): Promise<void> => {
  // The new window copies the session storage. An old attempt in it would hide who must finish.
  clearOpenRouterPkcePending();
  const opened = openSignInWindow();
  return startOpenRouterPkceLogin({
    callbackUrl: `${location.origin}${settingsPath("ai")}`,
    navigate: (url) => (opened ?? window).location.replace(url),
  });
};

/**
 * Runs in the sign-in window when the provider sends it back. Only the window that
 * started the sign-in can trade the code for a key, so this one passes the code on.
 * Returns false when this page must start as the normal app.
 */
export const handOverOpenRouterSignIn = (): boolean => {
  if (!hasCode() || loadOpenRouterPkcePending()) return false;
  // oxlint-disable-next-line unicorn/require-post-message-target-origin -- a channel has no target
  new BroadcastChannel(CHANNEL).postMessage(location.href);
  closeSignInWindow();
  return true;
};

interface SignInResult {
  readonly onKey: (secret: string) => void;
  readonly onError: (error: unknown) => void;
}

/** Finishes the sign-in, from the separate window or from this page when windows are blocked. */
export const useOpenRouterSignIn = ({ onKey, onError }: SignInResult): void => {
  const finish = useEffectEvent((url: string, isThisPage: boolean): void => {
    if (!isThisPage && !loadOpenRouterPkcePending()) return;
    completeOpenRouterPkceFromUrl({ url, cleanUrl: isThisPage }).then(
      (secret) => secret && onKey(secret),
      onError,
    );
  });
  useEffect(() => {
    if (hasCode()) finish(location.href, true);
    const channel = new BroadcastChannel(CHANNEL);
    channel.addEventListener("message", ({ data }) => finish(String(data), false));
    return () => channel.close();
  }, []);
};
