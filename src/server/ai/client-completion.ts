import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import type { ClientStatus, CompletionRequest, ModelListing } from "@/shared/ai-contract";
import { defaultCapabilities, type ClientProviderId } from "@/shared/providers";
import { antigravity } from "./clients/antigravity";
import { claude } from "./clients/claude";
import type { ClientProgram } from "./clients/client-program";
import { codex } from "./clients/codex";
import { runProgram } from "./clients/run-program";

/**
 * Runs the official, unmodified AI client programs. The owner signs in to them
 * on the server through the vendor's own flow, so this app never sees the login.
 */

const MAX_PARALLEL_RUNS = 2;

const PROGRAMS: Record<ClientProviderId, ClientProgram> = {
  "claude-code": claude,
  codex,
  antigravity,
};

const waiting: Array<() => void> = [];
let activeRuns = 0;

const withRunSlot = async <T>(task: () => Promise<T>): Promise<T> => {
  if (activeRuns >= MAX_PARALLEL_RUNS) await new Promise<void>((resolve) => waiting.push(resolve));
  else activeRuns++;
  try {
    return await task();
  } finally {
    const next = waiting.shift();
    if (next) next();
    else activeRuns--;
  }
};

export const completeWithClient = (
  provider: ClientProviderId,
  request: CompletionRequest,
  signal: AbortSignal | undefined,
): Promise<string> =>
  withRunSlot(async () => {
    const workspace = await mkdtemp(path.join(tmpdir(), "vibe-ai-"));
    try {
      return await PROGRAMS[provider].complete(request, { workspace, signal });
    } finally {
      await rm(workspace, { recursive: true, force: true });
    }
  });

export const listClientModels = async (provider: ClientProviderId): Promise<ModelListing[]> => {
  const models = await PROGRAMS[provider].listModels();
  return models.map((model) => ({
    ...model,
    capabilities: defaultCapabilities(provider, model.id),
  }));
};

export const readClientStatus = async (provider: ClientProviderId): Promise<ClientStatus> => {
  const { executable, statusCommand } = PROGRAMS[provider];
  if (!Bun.which(executable)) return { provider, state: "not-installed" };
  const { exitCode } = await runProgram(statusCommand, { cwd: tmpdir() });
  return { provider, state: exitCode === 0 ? "ready" : "signed-out" };
};
