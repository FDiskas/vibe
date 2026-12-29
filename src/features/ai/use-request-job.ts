import type { Route } from "@/features/routing/route";
import { useCallback } from "react";
import { navigate, settingsPath } from "@/app/router";
import { useEvolu } from "@/db/evolu";
import { enqueueJob, type JobRequest } from "@/features/jobs/job-runner";
import { findModel } from "@/features/local/known-models";
import { ensureDownloaded } from "@/features/local/model-download";
import { notifyInfo } from "@/lib/notify";

export const explainMissingAi = (): void => {
  notifyInfo("Pirma nustatykite DI", {
    description: "Lenta veikia ir be jo, bet šiam veiksmui reikia DI tiekėjo.",
    action: { label: "Nustatyti", onClick: () => navigate(settingsPath("ai")) },
  });
};

/** The first job of a local model asks for its download. False when the model cannot answer. */
const isModelReady = async ({ tier, models }: Route): Promise<boolean> => {
  const model = tier === "local" ? findModel(models.local) : undefined;
  return !model || ensureDownloaded(model);
};

/** Starts AI work, or leads to Settings when AI is not set up. */
export const useRequestJob = (): ((request: JobRequest & { route: Route }) => Promise<void>) => {
  const db = useEvolu();
  return useCallback(
    async (request) => {
      if (!(await isModelReady(request.route))) return;
      if (!(await enqueueJob(db, request))) explainMissingAi();
    },
    [db],
  );
};
