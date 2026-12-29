import { isSpendLimit, announceLimit } from "@/features/jobs/quota";
import { cancelJobs } from "@/features/jobs/job-runner";
import { useEvolu } from "@/db/evolu";
import { loadAllRows } from "@/db/queries";
import { useMutation } from "@tanstack/react-query";
import { CircleCheckIcon, CircleXIcon, Loader2Icon, PlugZapIcon } from "lucide-react";
import { ActionButton } from "@/components/action-button";
import { CONNECTION_TEST_LIMITS } from "@/features/routing/job-limits";
import { isPaidJob } from "@/features/routing/route";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { AiErrorReport } from "@/features/ai/ai-error-report";
import type { CompletionRequest } from "@/features/ai/ai-request";
import { executeCall } from "@/features/ai/execute-call";
import { usePricing } from "@/features/costs/pricing";
import { makeEntry } from "@/features/debug-log/entry";
import { record } from "@/features/debug-log/store";
import { useCredentials } from "./setting-store";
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

const testRequest = ({ credential, model, capabilities }: AiSetup): CompletionRequest => ({
  maxTokens: CONNECTION_TEST_LIMITS.answer,
  thinkingBudget: CONNECTION_TEST_LIMITS.thinking,
  credential,
  model,
  capabilities,
  system: "This is a connection test.",
  user: 'Set answer to "OK", as in {"answer":"OK"}.',
  images: [],
  webSearch: false,
  output: TEST_OUTPUT,
});

export const ConnectionTest = ({ setup }: { readonly setup: AiSetup }) => {
  const db = useEvolu();
  const pricing = usePricing();
  const credentials = useCredentials();
  const test = useMutation({
    mutationFn: async () => {
      const request = testRequest(setup);
      const result = await executeCall(request, {
        tier: "main",
        pricing,
        signal: new AbortController().signal,
      });
      const error =
        result.error ??
        (!result.response.trim() && new Error("The model returned an empty answer."));
      await record(
        db.appOwner.id,
        makeEntry(
          { ideaId: null, ideaTitle: "", jobKind: "connection-test" },
          request,
          result,
          error
            ? { status: "failed", error: error.message, validation: "not-checked" }
            : { status: "success", validation: "not-checked" },
          credentials.map((c) => c.secret),
        ),
      );
      if (error) throw error;
      return result.call.ms;
    },
    retry: false,
    onError: async (error) => {
      const { name, message } = describeError(error);
      if (isSpendLimit(name, message)) {
        cancelJobs(db, (await loadAllRows(db, "jobLog")).filter(isPaidJob));
        announceLimit(sanitizeSecrets(message, [setup.credential.secret]));
      }
    },
  });
  const failure = test.isError ? describeError(test.error) : null;
  return (
    <div className="grid min-w-0 gap-3">
      <ActionButton
        className="justify-self-start"
        disabledReason={test.isPending ? "Laukiama modelio atsakymo" : null}
        onClick={() => test.mutate()}
      >
        {test.isPending ? <Loader2Icon className="motion-safe:animate-spin" /> : <PlugZapIcon />}
        Tikrinti ryšį
      </ActionButton>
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
