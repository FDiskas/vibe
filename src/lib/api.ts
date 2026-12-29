import { createORPCClient, ORPCError } from "@orpc/client";
import { RPCLink } from "@orpc/client/fetch";
import type { RouterClient } from "@orpc/server";
import { QueryClient } from "@tanstack/react-query";
import type { AppRouter } from "@/server/router";
import { RPC_PATH } from "@/shared/api-paths";

const link = new RPCLink({ url: () => new URL(RPC_PATH, location.origin).href });

export const api: RouterClient<AppRouter> = createORPCClient(link);
export const queryClient = new QueryClient({
  defaultOptions: { queries: { retry: false, refetchOnWindowFocus: false } },
});

export interface ErrorDescription {
  readonly name: string;
  readonly message: string;
}

/** Finds the real cause of a failed call, also when a provider, the server or the network broke. */
export const describeError = (error: unknown): ErrorDescription => {
  if (error instanceof ORPCError) return { name: error.code, message: error.message };
  if (error instanceof Error) return { name: error.name, message: error.message };
  return { name: "UnknownError", message: String(error) };
};
