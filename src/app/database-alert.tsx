import { DatabaseIcon, RotateCcwIcon } from "lucide-react";
import { useSyncExternalStore } from "react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { run } from "@/db/evolu";

const { evoluError } = run.deps;

const MESSAGES = {
  OtherBuildRunningError:
    "Kita kortelė naudoja senesnę versiją. Uždarykite kitas šios programos korteles.",
  UnsupportedDbVersionError: "Duomenis atnaujino naujesnė versija. Įkelkite puslapį iš naujo.",
  DatabaseHeldError: "Duomenų bazę laiko kita kortelė. Uždarykite kitas šios programos korteles.",
  UnknownError: "Duomenų bazė neatsako. Įkelkite puslapį iš naujo.",
} as const;

/** Sits outside every boundary, because a blocked database keeps the rest waiting. */
export const DatabaseAlert = () => {
  const error = useSyncExternalStore(evoluError.subscribe, evoluError.get);
  if (!error) return null;
  return (
    <Alert variant="destructive" className="rounded-none border-x-0 border-t-0">
      <DatabaseIcon />
      <AlertTitle>Duomenų bazė nepasiekiama</AlertTitle>
      <AlertDescription className="flex flex-wrap items-center gap-2">
        <span>{MESSAGES[error.type]}</span>
        <Button variant="outline" onClick={() => location.reload()}>
          <RotateCcwIcon />
          Įkelti iš naujo
        </Button>
      </AlertDescription>
    </Alert>
  );
};
