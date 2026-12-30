import { useEffect } from "react";
import { navigate, settingsPath } from "@/app/router";
import { useEvolu } from "@/db/evolu";
import { notifyInfo } from "@/lib/notify";
import { startAutomation } from "./automation";
import { listenToEvents } from "./events";
import { BLOCKER_TEXTS, type AutomationBlocker } from "./paid-automation";

/** The wizard shows the state all the time, so one notice for each visit is enough. */
const createBudgetNotice = () => {
  let isShown = false;
  return (blocker: AutomationBlocker): void => {
    if (blocker !== "budget" || isShown) return;
    isShown = true;
    notifyInfo(BLOCKER_TEXTS.budget, {
      description: "Žingsnius galite paleisti patys. Prieš kiekvieną matysite kainą.",
      action: { label: "Keisti biudžetą", onClick: () => navigate(settingsPath("ai")) },
    });
  };
};

/** Turns the events of the stores into automatic jobs while the app is open. */
export const AutomationHost = () => {
  const db = useEvolu();
  useEffect(() => {
    const { handle, stop } = startAutomation(db, createBudgetNotice());
    const stopListening = listenToEvents(handle);
    return () => {
      stopListening();
      stop();
    };
  }, [db]);
  return null;
};
