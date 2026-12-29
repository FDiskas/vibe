/** API keys are left out on purpose: with one, the client bills credits instead of the subscription. */
const PASSED_VARIABLES = [
  "PATH",
  "HOME",
  "USERPROFILE",
  "APPDATA",
  "LOCALAPPDATA",
  "SystemRoot",
  "TEMP",
  "TMPDIR",
  "LANG",
  "HTTPS_PROXY",
  "SSL_CERT_FILE",
  "CLAUDE_CONFIG_DIR",
  "CLAUDE_CODE_OAUTH_TOKEN",
  "CODEX_HOME",
];

const clientEnvironment = (): Record<string, string> => ({
  ...Object.fromEntries(
    PASSED_VARIABLES.flatMap((name) => {
      const value = process.env[name];
      return value ? [[name, value]] : [];
    }),
  ),
  DISABLE_AUTOUPDATER: "1",
  AGY_CLI_DISABLE_AUTO_UPDATE: "1",
});

export interface RunResult {
  readonly exitCode: number;
  readonly stdout: string;
  readonly stderr: string;
}

interface RunOptions {
  readonly cwd: string;
  readonly input?: string;
  readonly signal?: AbortSignal | undefined;
}

export const runProgram = async (
  command: ReadonlyArray<string>,
  { cwd, input = "", signal }: RunOptions,
): Promise<RunResult> => {
  const child = Bun.spawn([...command], {
    cwd,
    env: clientEnvironment(),
    stdin: new Blob([input]),
    stdout: "pipe",
    stderr: "pipe",
    ...(signal && { signal }),
  });
  const [stdout, stderr, exitCode] = await Promise.all([
    new Response(child.stdout).text(),
    new Response(child.stderr).text(),
    child.exited,
  ]);
  return { stdout, stderr, exitCode };
};

/** The most useful explanation that a failed program left behind. */
export const describeFailure = ({ stderr, stdout, exitCode }: RunResult): string =>
  stderr.trim() || stdout.trim() || `exit code ${exitCode}`;
