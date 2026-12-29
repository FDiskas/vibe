import { guardAgainstCrash } from "./crash-guard";
import { installedBytes } from "./installs";
import { findModel } from "./known-models";
import { handleModelFailure, recoverWithLock } from "./model-failure";
import { markWorking, readHealth } from "./model-health";
import { isModelFailure, runWorker } from "./runtime";
import type { LocalInput } from "./worker-messages";

/** Runs one request. The caller holds the lock of the local model. */
export const answerLocally = async (
  id: string,
  input: LocalInput,
  signal: AbortSignal,
): Promise<string> => {
  await recoverWithLock();
  const model = findModel(id);
  if (!model) throw new Error("Nežinomas vietinis modelis.");
  const failure = readHealth().failures[id];
  if (failure)
    throw new Error(
      `Modelis „${model.name}“ šiame įrenginyje jau nepavyko, todėl nebandytas iš naujo. ${failure.error}`,
    );
  if (!(await installedBytes(id)))
    throw new Error("Pirmiausia atsisiųskite modelį išplėstiniuose nustatymuose.");
  try {
    const text = await guardAgainstCrash(id, () =>
      runWorker({ task: "answer", model, input }, { signal }),
    );
    markWorking(id);
    return text;
  } catch (error) {
    if (isModelFailure(error) && !signal.aborted) await handleModelFailure(model, error.message);
    throw error;
  }
};
