import { createORPCClient, ORPCError } from "@orpc/client";
import { RPCLink } from "@orpc/client/fetch";
import type { RouterClient } from "@orpc/server";
import { createTanstackQueryUtils } from "@orpc/tanstack-query";
import { QueryClient } from "@tanstack/react-query";
import type { AppRouter } from "@/server/router";
import { ACCESS_TOKEN_HEADER, RPC_PATH } from "@/shared/api-paths";
import { providerErrorSchema, type ProviderErrorData } from "@/shared/provider-error";
import { LOCAL_KEYS } from "./local-keys";
import { readLocal } from "./local-store";

const link = new RPCLink({
  url: () => new URL(RPC_PATH, location.origin).href,
  headers: (): Record<string, string> => {
    const token = readLocal(LOCAL_KEYS.accessToken);
    return token ? { [ACCESS_TOKEN_HEADER]: token } : {};
  },
});

export const api: RouterClient<AppRouter> = createORPCClient(link);
export const apiQuery = createTanstackQueryUtils(api);
export const queryClient = new QueryClient({
  defaultOptions: { queries: { retry: false, refetchOnWindowFocus: false } },
});

export const isUnauthorized = (error: unknown): boolean =>
  error instanceof ORPCError && error.code === "UNAUTHORIZED";

/** Finds the real cause of a failed call, also when the server or the network broke. */
export const describeError = (error: unknown): ProviderErrorData => {
  if (error instanceof ORPCError) {
    const providerError = providerErrorSchema.safeParse(error.data);
    if (providerError.success) return providerError.data;
    return { name: error.code, message: error.message, status: error.status };
  }
  if (error instanceof Error) return { name: error.name, message: error.message, status: null };
  return { name: "UnknownError", message: String(error), status: null };
};
