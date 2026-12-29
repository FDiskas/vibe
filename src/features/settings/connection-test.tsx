import { useMutation } from "@tanstack/react-query";
import { CircleCheckIcon, CircleXIcon, Loader2Icon, PlugZapIcon } from "lucide-react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { AiErrorReport } from "@/features/ai/ai-error-report";
import { askProvider } from "@/features/ai/ask-provider";
import { describeError } from "@/lib/api";
import { formatElapsed } from "@/lib/format";
import { sanitizeSecrets } from "@/shared/sanitize";
import type { AiSetup } from "./setting-store";

/** Jobs ask for structured answers, so the test does too. Otherwise it passes where a job fails. */
const TEST_OUTPUT = {
  name: "connection_test",
  schema: {
    type: "object",
    properties: { answer: { type: "string" } },
    required: ["answer"],
    additionalProperties: false,
  },
};

const testConnection = async ({ credential, model, capabilities }: AiSetup): Promise<number> => {
  const startedAt = Date.now();
  const text = await askProvider({
    credential,
    model,
    capabilities,
    system: "This is a connection test.",
    user: 'Answer with this JSON object only: {"answer":"OK"}',
    images: [],
    webSearch: false,
    output: TEST_OUTPUT,
  });
  if (text.trim() === "") throw new Error("The model returned an empty answer.");
  return Date.now() - startedAt;
};

export const ConnectionTest = ({ setup }: { readonly setup: AiSetup }) => {
  const test = useMutation({ mutationFn: testConnection });
  const failure = test.isError ? describeError(test.error) : null;
  return (
    <div className="grid min-w-0 gap-3">
      <Button
        className="justify-self-start"
        disabled={test.isPending}
        onClick={() => test.mutate(setup)}
      >
        {test.isPending ? <Loader2Icon className="motion-safe:animate-spin" /> : <PlugZapIcon />}
        Tikrinti ryšį
      </Button>
      {test.isSuccess && (
        <Alert role="status">
          <CircleCheckIcon />
          <AlertTitle>Ryšys veikia</AlertTitle>
          <AlertDescription>Modelis atsakė per {formatElapsed(test.data)}.</AlertDescription>
        </Alert>
      )}
      {failure && (
        <Alert variant="destructive">
          <CircleXIcon />
          <AlertTitle>Ryšys neveikia</AlertTitle>
          <AlertDescription>
            <AiErrorReport
              error={{
                name: failure.name,
                message: sanitizeSecrets(failure.message, [setup.credential.secret]),
              }}
            />
          </AlertDescription>
        </Alert>
      )}
    </div>
  );
};
