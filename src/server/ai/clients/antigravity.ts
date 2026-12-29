import { rm } from "node:fs/promises";
import { homedir, tmpdir } from "node:os";
import path from "node:path";
import { z } from "zod";
import type { CompletionRequest } from "@/shared/ai-contract";
import { ProviderError } from "../provider-error";
import type { ClientProgram } from "./client-program";
import { describeFailure, runProgram } from "./run-program";

/** Google's `agy` program. It took over Google AI Pro and Ultra sign-in from Gemini CLI. */
const EXECUTABLE = "agy";
const AGENT_NAME = "vibe-answer";
const SEARCH_TOOL = "search_web";
/** The program returns a structured answer only through this tool. */
const FINISH_TOOL = "finish";

/** A second barrier behind the agent's tool list. */
const SESSION_SETTINGS = JSON.stringify({
  historySize: 0,
  permissions: {
    deny: [
      "command(*)",
      "read_file(*)",
      "write_file(*)",
      "read_url(*)",
      "execute_url(*)",
      "download_url(*)",
      "mcp(*)",
    ],
  },
});

/** Replaces the coding agent's own prompt and tools, so the program only answers. */
export const buildAgentFile = ({
  system,
  output,
  webSearch,
}: Pick<CompletionRequest, "system" | "output" | "webSearch">): string => {
  const tools = [...(webSearch ? [SEARCH_TOOL] : []), ...(output ? [FINISH_TOOL] : [])];
  return [
    "---",
    `name: ${AGENT_NAME}`,
    "description: Answers one request.",
    `tools: ${JSON.stringify(tools)}`,
    "excludeDefaultComponents: true",
    "mainAgent: true",
    "subagent: false",
    'commandExecutionPolicy: "off"',
    "---",
    "",
    system,
    "",
  ].join("\n");
};

const eventSchema = z.object({
  conversation_id: z.uuid().optional(),
  result: z
    .object({
      status: z.string(),
      response: z.string().nullish(),
      error: z.string().nullish(),
      structured_output: z.unknown().optional(),
    })
    .optional(),
});
type AntigravityEvent = z.infer<typeof eventSchema>;

const parseEvent = (line: string): AntigravityEvent[] => {
  try {
    return [eventSchema.parse(JSON.parse(line))];
  } catch {
    return [];
  }
};

/** Reads the event stream: one JSON object on each line. */
export const parseEvents = (stdout: string) => {
  const events = stdout.split("\n").flatMap(parseEvent);
  return {
    conversationId: events.find((event) => event.conversation_id)?.conversation_id ?? null,
    result: events.findLast((event) => event.result)?.result ?? null,
  };
};

/** Each line is a model id and a readable name, with a tab or a gap of spaces between them. */
export const parseModels = (stdout: string) =>
  [...stdout.matchAll(/^(\S+)(?:\t| {2,})\s*(\S.*?)\s*$/gm)].map(([, id = "", label = ""]) => ({
    id,
    label,
  }));

/** The program's own clean command leaves the transcripts of a conversation here. */
const transcriptFolder = (conversationId: string): string =>
  path.join(homedir(), ".gemini", "antigravity-cli", "brain", conversationId);

/** The program has no switch against saved conversations, so each one is deleted after its answer. */
const deleteConversation = async (conversationId: string): Promise<void> => {
  const run = await runProgram([EXECUTABLE, "conversations", "clean", "--yes", conversationId], {
    cwd: tmpdir(),
  });
  if (run.exitCode !== 0) {
    console.warn(`Antigravity kept conversation ${conversationId}: ${describeFailure(run)}`);
  }
  await rm(transcriptFolder(conversationId), { recursive: true, force: true });
};

export const antigravity: ClientProgram = {
  executable: EXECUTABLE,
  statusCommand: [EXECUTABLE, "login", "--status"],
  listModels: async () => {
    const run = await runProgram([EXECUTABLE, "models"], { cwd: tmpdir() });
    if (run.exitCode !== 0) throw new ProviderError("GeminiClientError", describeFailure(run));
    return parseModels(run.stdout);
  },
  complete: async (request, { workspace, signal }) => {
    const { user, model, output } = request;
    const schemaPath = path.join(workspace, "schema.json");
    await Bun.write(
      path.join(workspace, ".agents", "agents", `${AGENT_NAME}.md`),
      buildAgentFile(request),
    );
    if (output) await Bun.write(schemaPath, JSON.stringify(output.schema));
    const run = await runProgram(
      [
        EXECUTABLE,
        "--input-format",
        "stream-json",
        "--output-format",
        "stream-json",
        "--disable-slash-commands",
        "--agent",
        AGENT_NAME,
        "--settings",
        SESSION_SETTINGS,
        ...(output ? ["--json-schema", schemaPath] : []),
        ...(model ? ["--model", model] : []),
      ],
      {
        cwd: workspace,
        input: `${JSON.stringify({ event: "user", message: { content: user } })}\n`,
        signal,
      },
    );
    const { conversationId, result } = parseEvents(run.stdout);
    if (conversationId) await deleteConversation(conversationId);
    if (run.exitCode !== 0 || result?.status !== "SUCCESS") {
      throw new ProviderError("GeminiClientError", result?.error || describeFailure(run));
    }
    return result.structured_output === undefined
      ? (result.response ?? "")
      : JSON.stringify(result.structured_output);
  },
};
