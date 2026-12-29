import type { JobLogId, IdeaId } from "@/db/schema";
import { isFreeModel } from "@/features/costs/prices";
import { answerKeyOf, openAnswers } from "@/features/ai/answer-cache";
import { capabilitiesFor, executeCall } from "@/features/ai/execute-call";
import { makeEntry } from "@/features/debug-log/entry";
import { record } from "@/features/debug-log/store";
import { FIRST_ATTEMPT, LocalContextError, runAiTask, toRequest } from "@/features/ai/run-ai-task";
import type { Pricing } from "@/features/costs/charge";
import type { Call } from "@/features/costs/ledger";
import { JOB_LIMITS } from "@/features/routing/job-limits";
import { findModel } from "@/features/local/known-models";
import { LOCAL_CONTEXT_TOKENS, usableContext } from "@/features/local/local-model";
import type { FollowUp, Route } from "@/features/routing/route";
import type { AiSetup } from "@/features/settings/setting-store";
import type { JobKind } from "@/shared/statuses";
import { JobPausedError } from "./job-errors";
import type { JobContext } from "./job-runner";

export interface JobUsage {
  contextChars: number;
  outputChars: number;
  responseMs: number | null;
  calls: Call[];
}
interface Options {
  jobId: JobLogId;
  ideaId: IdeaId;
  ideaTitle: string;
  owner: string;
  secrets: string[];
  kind: JobKind;
  setup: AiSetup;
  route: Route;
  pricing: Pricing;
  signal: AbortSignal;
  onUsage: (usage: JobUsage) => void;
  onFollowUp?: (next: FollowUp) => void;
}
/** Lithuanian text needs about one token for two characters. */
const CHARS_PER_TOKEN = 16_000 / LOCAL_CONTEXT_TOKENS;
export const createJobAsk = ({
  jobId,
  ideaId,
  ideaTitle,
  owner,
  secrets,
  kind,
  setup,
  route,
  pricing,
  signal,
  onUsage,
  onFollowUp,
}: Options): JobContext["ask"] => {
  const { tier } = route;
  const model = route.models[tier];
  const local = tier === "local";
  const localModel = local ? findModel(model) : undefined;
  const localContext = localModel ? usableContext(localModel) : LOCAL_CONTEXT_TOKENS;
  const provider = setup.credential.provider;
  const first: FollowUp = {
    ...(route.repair ?? { ...FIRST_ATTEMPT, reason: route.reasons.join(" · ") }),
    tier,
  };
  const usage: JobUsage = { contextChars: 0, outputChars: 0, responseMs: null, calls: [] };
  return (task) =>
    runAiTask(task, first, {
      repeatsForFree: !local && isFreeModel(model),
      ...(onFollowUp && { onFollowUp }),
      complete: async (attempt) => {
        const { reason, correction, withoutReasoning } = attempt;
        if (!local && (!route.provider || !model || route.provider !== provider))
          throw new Error("Šiai pakopai reikia DI tiekėjo. Patikrinkite nustatymus.");
        const capabilities = capabilitiesFor(setup, tier, model);
        const { answer: maxTokens, thinking } = JOB_LIMITS[kind];
        const request = {
          ...toRequest(task, { ...setup, model, language: route.language, capabilities }),
          maxTokens,
          thinkingBudget: withoutReasoning ? 0 : thinking,
        };
        request.user += correction;
        if (task.images?.length && !capabilities.vision)
          throw new Error("Pasirinktas modelis nepalaiko vaizdų.");
        if (
          local &&
          !task.sentences &&
          (request.user.length + request.system.length > localContext * CHARS_PER_TOKEN ||
            maxTokens >= localContext)
        )
          throw new LocalContextError();
        const answers = await openAnswers(
          await answerKeyOf({
            ideaId,
            request,
            input: task.cacheContext ?? task.context,
            sentences: task.sentences,
            source: local ? null : [provider, setup.credential.baseUrl],
          }),
        );
        const cached = await answers.find();
        signal.throwIfAborted();
        const at = new Date().toISOString();
        const base = {
          at,
          tier,
          provider: local ? "local" : provider,
          model,
          reason,
          ms: 0,
          cost: 0,
        };
        if (cached && cached.headers.get("job") !== jobId) {
          usage.calls.push({ ...base, version: "cache", hit: true });
          onUsage(usage);
          return { text: await cached.text() };
        }
        if (local) await answers.refuseRepeatedFailure(request.user);
        usage.contextChars += request.system.length + request.user.length;
        const result = await executeCall(request, {
          jobId,
          tier,
          reason,
          pricing,
          signal,
          sentences: task.sentences,
        });
        if (signal.reason instanceof JobPausedError) throw signal.reason;
        attempt.finish = (outcome) =>
          record(
            owner,
            makeEntry(
              { ideaId, ideaTitle, jobKind: kind, automatic: route.automatic === true },
              request,
              result,
              outcome,
              secrets,
              task.sentences,
            ),
          );
        const { call, response: text } = result;
        usage.calls.push(call);
        usage.outputChars += text.length;
        usage.responseMs = (usage.responseMs ?? 0) + call.ms;
        onUsage(usage);
        if (result.error) throw result.error;
        return {
          text,
          save: async () => {
            await answers.save(text, jobId);
            signal.throwIfAborted();
          },
          ...(local && { reject: (problem) => answers.saveFailure(request.user, problem) }),
        };
      },
    });
};
