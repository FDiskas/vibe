import type { JobLogId } from "@/db/schema";
import { charge, isFreeModel, rateKey, REJECTED } from "@/features/costs/prices";
import type { Call } from "@/features/costs/ledger";
import type { AttemptData } from "@/features/debug-log/entry";
import { redact } from "@/features/debug-log/redact";
import {
  JobCancelledError,
  JobInterruptedError,
  JobRequestError,
} from "@/features/jobs/job-errors";
import { answerLocally } from "@/features/local/answer-locally";
import { findModel } from "@/features/local/known-models";
import type { Tier } from "@/features/routing/route";
import type { AiSetup, Settings } from "@/features/settings/setting-store";
import { defaultCapabilities } from "@/shared/providers";
import type { CompletionRequest } from "./ai-request";
import { askProvider } from "./ask-provider";
import { askInBackground } from "./background/ask-in-background";
import { outputCap, thinkingControl } from "./providers/thinking";
import { measure } from "./background/ai-worker";
import { checkOutputLimit } from "./output-limit";
import { LocalContextError, LocalModelError } from "./run-ai-task";
import { reportedUsage } from "./providers/usage";

export const localCapabilities = (model: string) => ({
  webSearch: false,
  structuredOutput: false,
  vision: findModel(model)?.vision ?? false,
});

export function capabilitiesFor(setup: AiSetup, tier: Tier, model: string) {
  const { provider } = setup.credential;
  if (tier === "local") return localCapabilities(model);
  const known =
    model === setup.model || provider === "custom"
      ? setup.capabilities
      : {
          ...defaultCapabilities(provider, model),
          ...(provider === "openrouter" && { vision: true }),
        };
  // Providers charge for a search also when the model itself is free.
  return isFreeModel(model) ? { ...known, webSearch: false } : known;
}

interface Options {
  tier: Tier;
  rates: Settings["rates"];
  signal: AbortSignal;
  jobId?: JobLogId;
  reason?: string;
  sentences?: readonly string[] | undefined;
}

function errorUsage(provider: AiSetup["credential"]["provider"], raw: string) {
  try {
    const body = JSON.parse(raw);
    return reportedUsage(provider, body?.usage ?? body?.usageMetadata);
  } catch {
    return undefined;
  }
}

/** A provider that refuses a request before it answers does not charge for it. */
const isRejected = ({ name }: { name: string }) => /^HTTP 4\d\d$/.test(name);

// Exactly one attempt, without routing, caching, validation or idea mutations.
export async function executeCall(
  request: CompletionRequest,
  { tier, rates, signal, jobId, reason, sentences }: Options,
): Promise<AttemptData & { error?: Error }> {
  const {
    model,
    credential: { provider, secret },
  } = request;
  const local = tier === "local";
  const start = Date.now();
  const call: Call = {
    at: new Date(start).toISOString(),
    model,
    tier,
    provider: local ? "local" : provider,
    cost: local ? 0 : null,
    version: local ? "local" : "unknown",
    ms: 0,
    ...(!local && {
      thinking: {
        budget: request.thinkingBudget,
        control: thinkingControl(request).label,
        outputCap: outputCap(request),
      },
    }),
    ...(reason && { reason }),
  };
  const data: AttemptData = { id: crypto.randomUUID(), call, response: "", rawResponse: "" };
  let measured = false;
  try {
    if (local) {
      const { system, user, images, maxTokens } = request;
      const input = { system, user, images: [...images], maxTokens, sentences };
      data.response = await answerLocally(model, input, signal);
      data.rawResponse = data.response;
    } else {
      const result = jobId
        ? await askInBackground(jobId, request, signal)
        : await measure(askProvider, request, signal);
      if (result.kind === "lost") throw new JobInterruptedError();
      if (result.kind === "cancelled") throw new JobCancelledError();
      data.id = result.id ?? data.id;
      call.at = result.at ?? call.at;
      call.ms = result.responseMs;
      measured = true;
      data.rawResponse = result.rawResponse ?? "";
      call.usage = result.kind === "answer" ? result.usage : errorUsage(provider, data.rawResponse);
      Object.assign(
        call,
        charge(provider, model, call.at.slice(0, 10), call.usage, rates[rateKey(provider, model)]),
      );
      if (result.kind === "error") {
        if (isRejected(result) && call.cost === null)
          Object.assign(call, { cost: 0, version: REJECTED });
        throw new JobRequestError(result);
      }
      call.model = redact(result.model ?? model, [secret]);
      if (call.thinking && result.thinkingLabel) call.thinking.control = result.thinkingLabel;
      data.response = result.text;
      checkOutputLimit(request, result);
    }
    signal.throwIfAborted();
    return data;
  } catch (error) {
    if (local && error instanceof Error && error.message === "LOCAL_CONTEXT")
      return { ...data, error: new LocalContextError() };
    const known = error instanceof Error ? error : new Error(String(error));
    // The reason of a stop, for example by the user, is not a problem of the model.
    const isModelProblem = local && !signal.aborted;
    return { ...data, error: isModelProblem ? new LocalModelError(known.message) : known };
  } finally {
    if (!measured) call.ms = Date.now() - start;
  }
}
