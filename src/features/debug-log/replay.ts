import { z } from "zod";
import type { Db } from "@/db/evolu";
import { loadAllRows } from "@/db/queries";
import { nowIso, toNumber } from "@/db/values";
import type { CompletionRequest } from "@/features/ai/ai-request";
import { capabilitiesFor, executeCall } from "@/features/ai/execute-call";
import { extractJson } from "@/features/ai/extract-json";
import { restoreImages } from "@/features/attachments/ai-images";
import { embedding, inspectDevice } from "@/features/local/models";
import { installed } from "@/features/local/runtime";
import { modelsFor, type Tier } from "@/features/routing/policy";
import { readSettings, resolveAiSetup } from "@/features/settings/setting-store";
import { getDeviceId } from "@/lib/device";
import { JOB_STUCK_AFTER_MS } from "@/shared/limits";
import { makeEntry, type DebugEntry, type Outcome } from "./entry";
import { record } from "./store";

function validate(entry: DebugEntry, response: string, error?: Error): Outcome {
  if (error) return { status: "failed", error: error.message, validation: "not-checked" };
  if (entry.jobKind === "connection-test" || !entry.prompt.output) {
    return response.trim()
      ? { status: "success", validation: "not-checked" }
      : { status: "failed", validation: "invalid", error: "Tuščias atsakymas." };
  }
  const value = extractJson(response);
  if (value === undefined)
    return { status: "failed", validation: "invalid", error: "Netinkamas JSON." };
  try {
    const { schema } = entry.prompt.output;
    // The router tolerates a missing confidence field. Never run the idea's handler.
    const check = z
      .fromJSONSchema({
        ...schema,
        ...(Array.isArray(schema.required) && {
          required: schema.required.filter((field) => field !== "confidence"),
        }),
      })
      .safeParse(value);
    return check.success
      ? { status: "success", validation: "valid" }
      : { status: "failed", validation: "invalid", error: z.prettifyError(check.error) };
  } catch {
    return { status: "success", validation: "not-checked" };
  }
}

export async function replay(db: Db, original: DebugEntry, tier: Tier) {
  const settings = readSettings(await loadAllRows(db, "setting"));
  const credentials = await loadAllRows(db, "credential");
  const api = resolveAiSetup(settings, credentials);
  const local = tier === "local";
  if (!local && !api) throw new Error("Nustatykite DI tiekėją.");
  const deviceModel = !local
    ? null
    : original.jobKind === "embeddings"
      ? embedding
      : (await inspectDevice()).model;
  const model = modelsFor(settings, deviceModel)[tier];
  if (!model) throw new Error("Šiame įrenginyje modelis neprieinamas.");
  if (local && !(await installed(model)))
    throw new Error("Pirmiausia atsisiųskite modelį DI nustatymuose.");

  const { images, sentences, ...prompt } = original.prompt;
  const capabilities = api
    ? capabilitiesFor(api, tier, model)
    : { vision: true, structuredOutput: false, webSearch: false };
  if (images.length && (!capabilities.vision || !original.ideaId))
    throw new Error("Šiam modeliui negalima perduoti vaizdų.");
  const request: CompletionRequest = {
    ...prompt,
    model,
    capabilities,
    credential: api?.credential ?? { provider: "custom", secret: "", baseUrl: null },
    images:
      images.length && original.ideaId ? await restoreImages(db, original.ideaId, images) : [],
    webSearch: prompt.webSearch && capabilities.webSearch,
  };
  const result = await executeCall(request, {
    tier,
    rates: settings.rates,
    signal: AbortSignal.timeout(JOB_STUCK_AFTER_MS),
    sentences,
  });
  const outcome = validate(original, result.response, result.error);
  const entry = makeEntry(
    original,
    request,
    result,
    outcome,
    credentials.map((c) => c.secret),
    sentences,
    original.id,
  );

  // Only ordinary billing metadata crosses into Evolu. A finished row of its
  // own kind cannot restart, satisfy a consistency check or apply an answer.
  const { call } = result;
  db.insert("jobLog", {
    ideaId: original.ideaId,
    jobKind: "replay",
    deviceId: getDeviceId(),
    status: outcome.status === "success" ? "done" : "failed",
    attempt: toNumber(1),
    queuedAt: call.at,
    startedAt: call.at,
    finishedAt: nowIso(),
    durationMs: toNumber(call.ms),
    responseMs: toNumber(call.ms),
    contextChars: toNumber(prompt.system.length + prompt.user.length),
    outputChars: toNumber(result.response.length),
    callsJson: JSON.stringify([{ ...call, model: entry.model }]),
  });
  await record(db.appOwner.id, entry);
  return entry;
}
