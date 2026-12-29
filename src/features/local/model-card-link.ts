import { useEffect, type RefObject } from "react";
import { settingsPath } from "@/app/router";
import { LOCAL_KEYS } from "@/lib/local-keys";
import { writeLocal } from "@/lib/local-store";

const hashOf = (id: string): string => `#model-${encodeURIComponent(id)}`;

/** The place in Settings that shows the download of one model. */
export const modelCardPath = (id: string): string => `${settingsPath("ai")}${hashOf(id)}`;

/** The cards of the models are among the advanced settings, which can be closed. */
export const unfoldModelCards = (): void => writeLocal(LOCAL_KEYS.advancedSettings, "1");

/** Shows the card that the address names, and puts the keyboard there. */
export const useCardFromAddress = (id: string, card: RefObject<HTMLElement | null>): void =>
  useEffect(() => {
    if (location.hash !== hashOf(id)) return;
    history.replaceState(null, "", location.pathname + location.search);
    card.current?.scrollIntoView({ block: "center" });
    card.current?.focus({ preventScroll: true });
  }, [id, card]);
