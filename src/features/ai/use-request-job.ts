import type { Route } from "@/features/routing/policy";
import { useCallback } from "react";
import { navigate, settingsPath } from "@/app/router";
import { useEvolu } from "@/db/evolu";
import { enqueueJob, type JobRequest } from "@/features/jobs/job-runner";
import { notifyInfo } from "@/lib/notify";

export const explainMissingAi = (): void => {
  notifyInfo("Pirma nustatykite DI", {
    description: "Lenta veikia ir be jo, bet šiam veiksmui reikia DI tiekėjo.",
    action: { label: "Nustatyti", onClick: () => navigate(settingsPath("ai")) },
  });
};

/** Starts AI work, or leads to Settings when AI is not set up. */
export const useRequestJob = (): ((request: JobRequest & { route: Route }) => Promise<void>) => {
  const db = useEvolu();
  return useCallback(
    async (request) => {
      if (!(await enqueueJob(db, request))) explainMissingAi();
    },
    [db],
  );
};
