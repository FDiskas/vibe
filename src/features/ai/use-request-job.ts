import { useCallback } from "react";
import { toast } from "sonner";
import { navigate, settingsPath } from "@/app/router";
import { useEvolu } from "@/db/evolu";
import { enqueueJob, type JobRequest } from "@/features/jobs/job-runner";

export const explainMissingAi = (): void => {
  toast("Pirma nustatykite DI", {
    description: "Lenta veikia ir be jo, bet šiam veiksmui reikia DI tiekėjo.",
    action: { label: "Nustatyti", onClick: () => navigate(settingsPath("ai")) },
  });
};

/** Starts AI work, or leads to Settings when AI is not set up. */
export const useRequestJob = (): ((request: JobRequest) => Promise<void>) => {
  const db = useEvolu();
  return useCallback(
    async (request) => {
      if (!(await enqueueJob(db, request))) explainMissingAi();
    },
    [db],
  );
};
