import { useEffect } from "react";
import { useEvolu } from "@/db/evolu";
import { startAutomation } from "./automation";
import { listenToEvents } from "./events";

/** Turns the events of the stores into automatic jobs while the app is open. */
export const AutomationHost = () => {
  const db = useEvolu();
  useEffect(() => {
    const { handle, stop } = startAutomation(db);
    const stopListening = listenToEvents(handle);
    return () => {
      stopListening();
      stop();
    };
  }, [db]);
  return null;
};
