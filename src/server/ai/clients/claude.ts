import { z } from "zod";
import type { CompletionRequest } from "@/shared/ai-contract";
import { ProviderError } from "../provider-error";
import type { ClientProgram } from "./client-program";
import { describeFailure, runProgram } from "./run-program";

const MODELS = ["opus", "sonnet", "haiku", "fable"];

const resultSchema = z.object({
  is_error: z.boolean().optional(),
  result: z.string().nullish(),
  structured_output: z.unknown().optional(),
});

const parseOutput = (stdout: string) => {
  try {
    return resultSchema.parse(JSON.parse(stdout));
  } catch {
    return null;
  }
};

const buildCommand = ({ system, model, output, webSearch }: CompletionRequest): string[] => [
  "claude",
  "--print",
  "--output-format",
  "json",
  "--no-session-persistence",
  "--safe-mode",
  "--strict-mcp-config",
  "--system-prompt",
  system,
  "--tools",
  webSearch ? "WebSearch" : "",
  ...(webSearch ? ["--allowedTools", "WebSearch"] : []),
  ...(model ? ["--model", model] : []),
  ...(output ? ["--json-schema", JSON.stringify(output.schema)] : []),
];

export const claude: ClientProgram = {
  executable: "claude",
  statusCommand: ["claude", "auth", "status"],
  listModels: async () => MODELS.map((id) => ({ id, label: id })),
  complete: async (request, { workspace, signal }) => {
    const run = await runProgram(buildCommand(request), {
      cwd: workspace,
      input: request.user,
      signal,
    });
    const parsed = parseOutput(run.stdout);
    if (run.exitCode !== 0 || !parsed || parsed.is_error) {
      throw new ProviderError("ClaudeClientError", parsed?.result || describeFailure(run));
    }
    return parsed.structured_output === undefined
      ? (parsed.result ?? "")
      : JSON.stringify(parsed.structured_output);
  },
};
