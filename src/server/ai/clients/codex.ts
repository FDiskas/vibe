import path from "node:path";
import { ProviderError } from "../provider-error";
import type { ClientProgram } from "./client-program";
import { describeFailure, runProgram } from "./run-program";

export const codex: ClientProgram = {
  executable: "codex",
  statusCommand: ["codex", "login", "status"],
  listModels: async () => [],
  complete: async ({ system, user, model, output, webSearch }, { workspace, signal }) => {
    const schemaPath = path.join(workspace, "schema.json");
    const answerPath = path.join(workspace, "answer.txt");
    if (output) await Bun.write(schemaPath, JSON.stringify(output.schema));
    const run = await runProgram(
      [
        "codex",
        "exec",
        "--ephemeral",
        "--skip-git-repo-check",
        "--sandbox",
        "read-only",
        "--web-search",
        webSearch ? "live" : "disabled",
        "--output-last-message",
        answerPath,
        ...(output ? ["--output-schema", schemaPath] : []),
        ...(model ? ["--model", model] : []),
        "-",
      ],
      { cwd: workspace, input: `${system}\n\n---\n\n${user}`, signal },
    );
    const answer = Bun.file(answerPath);
    if (run.exitCode !== 0 || !(await answer.exists())) {
      throw new ProviderError("CodexClientError", describeFailure(run));
    }
    return answer.text();
  },
};
