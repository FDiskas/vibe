import type { AiCredential, CompletionRequest, ModelListing } from "./ai-request";
import { listModels } from "./providers/model-listing";
import { toProviderError } from "./providers/provider-error";

/**
 * Sends one request from this browser straight to the provider, so the key never
 * reaches the app server. The provider libraries are large and load on first use.
 */
export const askProvider = async (
  request: CompletionRequest,
  signal?: AbortSignal,
): Promise<string> => {
  try {
    const { completeRequest } = await import("./providers/completion");
    return await completeRequest(request, signal);
  } catch (error) {
    throw toProviderError(error, request.credential.secret);
  }
};

export const listProviderModels = async (credential: AiCredential): Promise<ModelListing[]> => {
  try {
    return await listModels(credential);
  } catch (error) {
    throw toProviderError(error, credential.secret);
  }
};
