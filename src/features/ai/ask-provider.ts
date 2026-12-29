import type { Completion } from "./providers/completion";
import { redact } from "@/features/debug-log/redact";
import { stripSignatures } from "./strip-signatures";
import type { AiCredential, CompletionRequest, ModelListing } from "./ai-request";
import { listModels } from "./providers/model-listing";
import { toProviderError } from "./providers/provider-error";

/**
 * Sends one request from this browser straight to the provider, so the key never
 * reaches the app server. The completion client loads on first use.
 */
export const askProvider = async (
  request: CompletionRequest,
  signal?: AbortSignal,
): Promise<Completion> => {
  const { secret } = request.credential;
  let rawResponse = "";
  try {
    const { completeRequest } = await import("./providers/completion");
    const result = await completeRequest(request, signal, (body) => {
      rawResponse = redact(stripSignatures(body), [secret]);
    });
    return { ...result, rawResponse };
  } catch (error) {
    const failure = toProviderError(error, secret);
    failure.rawResponse = rawResponse;
    throw failure;
  }
};

export const listProviderModels = async (credential: AiCredential): Promise<ModelListing[]> => {
  try {
    return await listModels(credential);
  } catch (error) {
    throw toProviderError(error, credential.secret);
  }
};
