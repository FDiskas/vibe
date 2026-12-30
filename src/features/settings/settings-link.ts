import { useEffect, type RefObject } from "react";
import { navigate, replaceHash, settingsPath, useHash } from "@/app/router";
import { LOCAL_KEYS } from "@/lib/local-keys";
import { writeLocal } from "@/lib/local-store";

export const PRICES_HASH = "#kainos";

/** Some places stand among the advanced settings, which can be closed. */
export const unfoldAdvanced = (): void => writeLocal(LOCAL_KEYS.advancedSettings, "1");

export const openPrices = (): void => {
  unfoldAdvanced();
  navigate(settingsPath("ai") + PRICES_HASH);
};

/** Shows the card that the address names, and puts the keyboard there. */
export const useCardFromAddress = (cardHash: string, card: RefObject<HTMLElement | null>): void => {
  const hash = useHash();
  useEffect(() => {
    if (hash !== cardHash) return;
    replaceHash("");
    card.current?.scrollIntoView({ block: "center" });
    card.current?.focus({ preventScroll: true });
  }, [hash, cardHash, card]);
};
